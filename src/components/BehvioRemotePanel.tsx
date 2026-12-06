import React, { useEffect, useRef, useState } from 'react';
import { MonitorSmartphone, Copy, RefreshCw, Maximize2, Power, ShieldCheck } from 'lucide-react';

interface BehvioRemotePanelProps {
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

// Minimal MQTT 3.1.1 over WebSocket binary packet helper (zero external deps)
function encodeStr(s: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(s));
  return [(bytes.length >> 8) & 0xff, bytes.length & 0xff, ...bytes];
}
function encodeRemainingLen(len: number): number[] {
  const out: number[] = [];
  do {
    let d = len % 128;
    len = Math.floor(len / 128);
    if (len > 0) d |= 128;
    out.push(d);
  } while (len > 0);
  return out;
}
function mqttConnectPacket(clientId: string): Uint8Array {
  const varHdr = [0, 4, 77, 81, 84, 84, 4, 2, 0, 60];
  const payload = encodeStr(clientId);
  const rem = encodeRemainingLen(varHdr.length + payload.length);
  return new Uint8Array([0x10, ...rem, ...varHdr, ...payload]);
}
function mqttSubscribePacket(topic: string, msgId = 1): Uint8Array {
  const varHdr = [(msgId >> 8) & 0xff, msgId & 0xff];
  const payload = [...encodeStr(topic), 0];
  const rem = encodeRemainingLen(varHdr.length + payload.length);
  return new Uint8Array([0x82, ...rem, ...varHdr, ...payload]);
}
function mqttPublishPacket(topic: string, msg: string): Uint8Array {
  const tBytes = encodeStr(topic);
  const mBytes = Array.from(new TextEncoder().encode(msg));
  const rem = encodeRemainingLen(tBytes.length + mBytes.length);
  return new Uint8Array([0x30, ...rem, ...tBytes, ...mBytes]);
}
function parseMqttPublish(buf: Uint8Array): { topic: string; payload: string } | null {
  if ((buf[0] & 0xf0) !== 0x30) return null;
  let idx = 1;
  let mult = 1;
  let rem = 0;
  let b = 0;
  do {
    b = buf[idx++];
    rem += (b & 127) * mult;
    mult *= 128;
  } while ((b & 128) !== 0 && idx < buf.length);
  const tLen = (buf[idx] << 8) | buf[idx + 1];
  idx += 2;
  const topic = new TextDecoder().decode(buf.slice(idx, idx + tLen));
  idx += tLen;
  const payload = new TextDecoder().decode(buf.slice(idx));
  return { topic, payload };
}

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

export const BehvioRemotePanel: React.FC<BehvioRemotePanelProps> = ({ onNotify }) => {
  const [myId, setMyId] = useState('...');
  const [myPass, setMyPass] = useState('...');
  const [hostEnabled, setHostEnabled] = useState(true);
  const [targetId, setTargetId] = useState('');
  const [targetPass, setTargetPass] = useState('');
  const [signalOnline, setSignalOnline] = useState(false);
  const [connState, setConnState] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [role, setRole] = useState<'none' | 'host' | 'viewer'>('none');
  const [controlActive, setControlActive] = useState(true);

  const wsRef = useRef<WebSocket | null>(null);
  const pingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const myIdRef = useRef('');
  const myPassRef = useRef('');
  const hostEnabledRef = useRef(true);

  useEffect(() => {
    hostEnabledRef.current = hostEnabled;
  }, [hostEnabled]);

  const cleanupPeer = () => {
    dcRef.current?.close();
    dcRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    window.behvio.remote.stopInput().catch(() => {});
    setConnState('idle');
    setRole('none');
  };

  useEffect(() => {
    let alive = true;
    window.behvio.remote.getIdentity().then(({ id, password }) => {
      if (!alive) return;
      setMyId(id);
      setMyPass(password);
      const cleanId = id.replace(/\s+/g, '');
      myIdRef.current = cleanId;
      myPassRef.current = password;

      const connectWs = () => {
        if (!alive) return;
        const ws = new WebSocket('wss://broker.emqx.io:8084/mqtt', 'mqtt');
        ws.binaryType = 'arraybuffer';
        wsRef.current = ws;

        ws.onopen = () => {
          ws.send(mqttConnectPacket(`bhv_${cleanId}_${Math.floor(Math.random() * 9999)}`));
          if (pingRef.current) clearInterval(pingRef.current);
          pingRef.current = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(new Uint8Array([0xc0, 0x00])); // MQTT PINGREQ
            }
          }, 25000);
        };

        ws.onclose = () => {
          setSignalOnline(false);
          if (pingRef.current) clearInterval(pingRef.current);
          if (alive) setTimeout(connectWs, 3000);
        };

        ws.onerror = () => {
          setSignalOnline(false);
        };

        ws.onmessage = async (ev) => {
          const u8 = new Uint8Array(ev.data as ArrayBuffer);
          if (u8[0] === 0x20) {
            setSignalOnline(true);
            ws.send(mqttSubscribePacket(`behvio/remote/${cleanId}`));
            return;
          }
          const pub = parseMqttPublish(u8);
          if (!pub) return;
          try {
            const msg = JSON.parse(pub.payload);
            if (msg.type === 'offer') {
              if (!hostEnabledRef.current || msg.password !== myPassRef.current) {
                ws.send(
                  mqttPublishPacket(
                    `behvio/remote/${msg.from}`,
                    JSON.stringify({ type: 'rejected', reason: 'Parola hatalı veya erişim kapalı.' })
                  )
                );
                return;
              }
              cleanupPeer();
              setRole('host');
              setConnState('connecting');
              const stream = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: false,
              });
              streamRef.current = stream;
              const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
              pcRef.current = pc;
              stream.getTracks().forEach((tr) => pc.addTrack(tr, stream));
              pc.ondatachannel = (dce) => {
                const ch = dce.channel;
                dcRef.current = ch;
                ch.onmessage = (m) => {
                  window.behvio.remote.injectInput(String(m.data));
                };
              };
              pc.onicecandidate = (ice) => {
                if (ice.candidate) {
                  ws.send(
                    mqttPublishPacket(
                      `behvio/remote/${msg.from}`,
                      JSON.stringify({ type: 'ice', candidate: ice.candidate })
                    )
                  );
                }
              };
              pc.onconnectionstatechange = () => {
                if (pc.connectionState === 'connected') {
                  setConnState('connected');
                  onNotify('Uzak bağlantı kuruldu! Karşı taraf ekranını görüntülüyor.', 'info');
                } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
                  cleanupPeer();
                }
              };
              await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              ws.send(
                mqttPublishPacket(
                  `behvio/remote/${msg.from}`,
                  JSON.stringify({ type: 'answer', sdp: answer })
                )
              );
            } else if (msg.type === 'answer' && pcRef.current) {
              if (timeoutRef.current) clearTimeout(timeoutRef.current);
              await pcRef.current.setRemoteDescription(new RTCSessionDescription(msg.sdp));
            } else if (msg.type === 'ice' && pcRef.current && msg.candidate) {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
            } else if (msg.type === 'rejected') {
              if (timeoutRef.current) clearTimeout(timeoutRef.current);
              cleanupPeer();
              onNotify(msg.reason || 'Bağlantı reddedildi.', 'error');
            }
          } catch {
            // ignore malformed
          }
        };
      };
      connectWs();
    });

    return () => {
      alive = false;
      if (pingRef.current) clearInterval(pingRef.current);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      cleanupPeer();
      wsRef.current?.close();
    };
  }, []);

  const handleConnect = async () => {
    const cleanTarget = targetId.replace(/\s+/g, '');
    if (!cleanTarget || !targetPass.trim()) {
      onNotify('Karşı tarafın Behvio Kimlik ve Parolasını girmelisin.', 'error');
      return;
    }

    // Same-PC loopback WebRTC test so user can verify live streaming immediately on 1 PC
    if (cleanTarget === myIdRef.current) {
      if (targetPass.trim() !== myPassRef.current) {
        onNotify('Parola hatalı!', 'error');
        return;
      }
      try {
        cleanupPeer();
        setRole('viewer');
        setConnState('connecting');
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        streamRef.current = stream;
        const pcHost = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        const pcView = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        pcRef.current = pcView;
        stream.getTracks().forEach((tr) => pcHost.addTrack(tr, stream));
        pcHost.onicecandidate = (e) => e.candidate && pcView.addIceCandidate(e.candidate).catch(() => {});
        pcView.onicecandidate = (e) => e.candidate && pcHost.addIceCandidate(e.candidate).catch(() => {});
        pcView.ontrack = (ev) => {
          if (videoRef.current && ev.streams[0]) {
            videoRef.current.srcObject = ev.streams[0];
          }
        };
        pcView.onconnectionstatechange = () => {
          if (pcView.connectionState === 'connected') {
            setConnState('connected');
            onNotify('Behvio Uzaktan Bağlantı yerel testi başarılı (60 FPS WebRTC aktif)!', 'success');
          }
        };
        const offer = await pcHost.createOffer();
        await pcHost.setLocalDescription(offer);
        await pcView.setRemoteDescription(offer);
        const answer = await pcView.createAnswer();
        await pcView.setLocalDescription(answer);
        await pcHost.setRemoteDescription(answer);
      } catch (err) {
        cleanupPeer();
        onNotify(`Ekran yakalama hatası: ${err instanceof Error ? err.message : String(err)}`, 'error');
      }
      return;
    }

    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      onNotify('Sinyal sunucusuna bağlanılıyor, birkaç saniye sonra tekrar dene.', 'error');
      return;
    }
    cleanupPeer();
    setRole('viewer');
    setConnState('connecting');

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;
    pc.addTransceiver('video', { direction: 'recvonly' });
    const dc = pc.createDataChannel('control');
    dcRef.current = dc;

    pc.ontrack = (ev) => {
      if (videoRef.current && ev.streams[0]) {
        videoRef.current.srcObject = ev.streams[0];
      }
    };
    pc.onicecandidate = (ice) => {
      if (ice.candidate) {
        wsRef.current?.send(
          mqttPublishPacket(
            `behvio/remote/${cleanTarget}`,
            JSON.stringify({ type: 'ice', candidate: ice.candidate })
          )
        );
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setConnState('connected');
        onNotify('Behvio Uzaktan Bağlantı kuruldu!', 'success');
      } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        cleanupPeer();
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    wsRef.current.send(
      mqttPublishPacket(
        `behvio/remote/${cleanTarget}`,
        JSON.stringify({
          type: 'offer',
          from: myIdRef.current,
          password: targetPass.trim(),
          sdp: offer,
        })
      )
    );
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      if (pcRef.current && pcRef.current.connectionState !== 'connected') {
        cleanupPeer();
        onNotify('Karşı bilgisayar yanıt vermedi — Behvio açık ve ID/Parola doğru olduğundan emin ol.', 'error');
      }
    }, 15000);
  };

  const sendControl = (line: string) => {
    if (controlActive && dcRef.current?.readyState === 'open') {
      dcRef.current.send(line);
    }
  };

  const handleVideoMouseMove = (e: React.MouseEvent<HTMLVideoElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xn = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const yn = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    sendControl(`M|${xn.toFixed(4)}|${yn.toFixed(4)}`);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: My Behvio ID & Password */}
        <div className="glass-card rounded-2xl p-5 space-y-4 border border-violet-500/20">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-black text-white">
              <MonitorSmartphone className="w-4 h-4 text-violet-400" />
              Sizin Behvio Kimliğiniz
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={hostEnabled}
                onChange={(e) => setHostEnabled(e.target.checked)}
                className="accent-violet-500"
              />
              Erişim İzni Açık
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-black/35 border border-white/[0.08]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Behvio Kimlik (ID)</div>
              <div className="flex items-center justify-between mt-1">
                <span className="text-lg font-black text-white tracking-wider tabular-nums">{myId}</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(myId.replace(/\s+/g, ''));
                    onNotify('Behvio Kimlik kopyalandı!', 'info');
                  }}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-black/35 border border-white/[0.08]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tek Kullanımlık Parola</div>
              <div className="flex items-center justify-between mt-1">
                <span className="text-lg font-black text-cyan-300 tracking-wider font-mono">{myPass}</span>
                <button
                  onClick={async () => {
                    const next = await window.behvio.remote.regenPassword();
                    setMyPass(next.password);
                    myPassRef.current = next.password;
                    onNotify('Yeni parola oluşturuldu.', 'info');
                  }}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 rounded-xl p-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Behvio Uzaktan Bağlantı • Uçtan uca şifreli WebRTC</span>
            </div>
            <span className={`font-black ${signalOnline ? 'text-emerald-300' : 'text-amber-300'}`}>
              {signalOnline ? '● Çevrimiçi' : '○ Bağlanıyor...'}
            </span>
          </div>
        </div>

        {/* Right: Connect to Peer */}
        <div className="glass-card rounded-2xl p-5 space-y-4 border border-cyan-500/20">
          <div className="text-sm font-black text-white">Behvio Uzaktan Bağlantı — Masaüstünü Denetle</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1">Karşı Behvio Kimlik (ID)</label>
              <input
                type="text"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                placeholder="Örn: 482 193 704"
                className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-[#0a0e18] border border-white/10 text-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1">Parola</label>
              <input
                type="text"
                value={targetPass}
                onChange={(e) => setTargetPass(e.target.value)}
                placeholder="Örn: bhv7k2"
                className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-[#0a0e18] border border-white/10 text-white"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {connState === 'idle' ? (
              <>
                <button
                  onClick={handleConnect}
                  className="px-6 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white cursor-pointer"
                >
                  Bağlan ve Kontrol Et
                </button>
                <button
                  onClick={() => {
                    setTargetId(myId);
                    setTargetPass(myPass);
                    onNotify('Kendi kimliğin dolduruldu — "Bağlan ve Kontrol Et" ile anında test edebilirsin.', 'info');
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 cursor-pointer"
                >
                  Kendinle Test Et
                </button>
              </>
            ) : (
              <button
                onClick={cleanupPeer}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                <Power className="w-3.5 h-3.5" />
                {connState === 'connecting' ? 'Bağlanıyor (İptal Et)' : 'Bağlantıyı Kes'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Remote Viewer Canvas */}
      {role === 'viewer' && (
        <div className="glass-card rounded-2xl p-3 space-y-2 border border-cyan-500/30">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-black text-cyan-300">
              Behvio Uzaktan Bağlantı • {connState === 'connected' ? 'Canlı 60 FPS • Uzak Fare & Klavye Kontrolü Aktif' : 'Bağlanıyor...'}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setControlActive((c) => !c)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  controlActive
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : 'bg-white/5 border-white/10 text-slate-400'
                }`}
              >
                {controlActive ? 'Fare/Klavye Kontrolü: AÇIK' : 'Sadece İzle'}
              </button>
              <button
                onClick={() => videoRef.current?.requestFullscreen?.()}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/10 hover:bg-white/15 text-white cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" /> Tam Ekran
              </button>
            </div>
          </div>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            tabIndex={0}
            onMouseMove={handleVideoMouseMove}
            onMouseDown={(e) => {
              e.currentTarget.focus();
              sendControl(`MD|${e.button}`);
            }}
            onMouseUp={(e) => sendControl(`MU|${e.button}`)}
            onWheel={(e) => sendControl(`W|${e.deltaY > 0 ? -120 : 120}`)}
            onKeyDown={(e) => {
              e.preventDefault();
              sendControl(`KD|${e.keyCode}`);
            }}
            onKeyUp={(e) => {
              e.preventDefault();
              sendControl(`KU|${e.keyCode}`);
            }}
            onContextMenu={(e) => e.preventDefault()}
            className="w-full aspect-video bg-black rounded-xl border border-white/10 cursor-crosshair outline-none"
          />
        </div>
      )}
    </div>
  );
};
