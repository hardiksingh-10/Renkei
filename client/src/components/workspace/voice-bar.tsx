"use client";

import { Mic, MicOff, Radio, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Peer, { type Instance as PeerInstance, type SignalData } from "simple-peer";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getSocket } from "@/lib/socket";
import { StreamServiceMsg } from "@/types/message";

interface VoiceBarProps {
	users: Record<string, string>;
	myCustomId: string | null;
}

export function VoiceBar({ users, myCustomId }: VoiceBarProps) {
	const socket = getSocket();
	const [micOn, setMicOn] = useState(false);
	const [speakerOn, setSpeakerOn] = useState(true);
	const [isSpeaking, setIsSpeaking] = useState(false);
	const [remoteSpeaking, setRemoteSpeaking] = useState<Record<string, boolean>>(
		{},
	);
	const [remoteMic, setRemoteMic] = useState<Record<string, boolean>>({});
	const [pttActive, setPttActive] = useState(false);

	const streamRef = useRef<MediaStream | null>(null);
	const peersRef = useRef<Record<string, PeerInstance>>({});
	const audioElsRef = useRef<Record<string, HTMLAudioElement>>({});
	const analyserTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

	useEffect(() => {
		const handleUserReady = (targetUserID: string) => {
			if (!streamRef.current || peersRef.current[targetUserID]) return;
			const peer = new Peer({
				initiator: true,
				trickle: false,
				stream: streamRef.current,
			});
			peer.on("signal", (signal: SignalData) => {
				socket.emit(StreamServiceMsg.SIGNAL, { signal, targetUserID });
			});
			peer.on("stream", (remoteStream: MediaStream) => {
				let audio = audioElsRef.current[targetUserID];
				if (!audio) {
					audio = new Audio();
					audio.autoplay = true;
					audioElsRef.current[targetUserID] = audio;
				}
				audio.srcObject = remoteStream;
				audio.muted = !speakerOn;
			});
			peersRef.current[targetUserID] = peer;
		};

		const handleSignal = ({
			userID,
			signal,
		}: {
			userID: string;
			signal: unknown;
		}) => {
			let peer = peersRef.current[userID];
			if (!peer) {
				peer = new Peer({
					initiator: false,
					trickle: false,
					stream: streamRef.current ?? undefined,
				});
				peer.on("signal", (sig: SignalData) => {
					socket.emit(StreamServiceMsg.SIGNAL, {
						signal: sig,
						targetUserID: userID,
					});
				});
				peer.on("stream", (remoteStream: MediaStream) => {
					let audio = audioElsRef.current[userID];
					if (!audio) {
						audio = new Audio();
						audio.autoplay = true;
						audioElsRef.current[userID] = audio;
					}
					audio.srcObject = remoteStream;
					audio.muted = !speakerOn;
				});
				peersRef.current[userID] = peer;
			}
			peer.signal(signal as SignalData);
		};

		const handleMicState = ({
			userID,
			micOn: state,
		}: {
			userID: string;
			micOn: boolean;
		}) => {
			setRemoteMic((prev) => ({ ...prev, [userID]: state }));
		};

		const handleSpeaking = ({
			userID,
			speaking,
		}: {
			userID: string;
			speaking: boolean;
		}) => {
			setRemoteSpeaking((prev) => ({ ...prev, [userID]: speaking }));
		};

		socket.on(StreamServiceMsg.USER_READY, handleUserReady);
		socket.on(StreamServiceMsg.SIGNAL, handleSignal);
		socket.on(StreamServiceMsg.MIC_STATE, handleMicState);
		socket.on(StreamServiceMsg.SPEAKING_STATE, handleSpeaking);

		return () => {
			socket.off(StreamServiceMsg.USER_READY, handleUserReady);
			socket.off(StreamServiceMsg.SIGNAL, handleSignal);
			socket.off(StreamServiceMsg.MIC_STATE, handleMicState);
			socket.off(StreamServiceMsg.SPEAKING_STATE, handleSpeaking);
		};
	}, [socket, speakerOn]);

	const startMic = async () => {
		try {
			if (!streamRef.current) {
				const stream = await navigator.mediaDevices.getUserMedia({
					audio: true,
					video: false,
				});
				streamRef.current = stream;

				// Setup speaking level detector
				const ctx = new AudioContext();
				const src = ctx.createMediaStreamSource(stream);
				const analyser = ctx.createAnalyser();
				analyser.fftSize = 256;
				src.connect(analyser);
				const data = new Uint8Array(analyser.frequencyBinCount);
				analyserTimerRef.current = setInterval(() => {
					analyser.getByteFrequencyData(data);
					const avg =
						data.reduce((sum, v) => sum + v, 0) / Math.max(1, data.length);
					const speakingNow = avg > 14;
					setIsSpeaking(speakingNow);
					socket.emit(StreamServiceMsg.SPEAKING_STATE, speakingNow);
				}, 250);

				socket.emit(StreamServiceMsg.STREAM_READY);
			}
			for (const track of streamRef.current.getAudioTracks()) {
				track.enabled = true;
			}
			setMicOn(true);
			socket.emit(StreamServiceMsg.MIC_STATE, true);
		} catch {
			toast.error("Microphone permission denied or unavailable.");
		}
	};

	const stopMic = () => {
		if (streamRef.current) {
			for (const track of streamRef.current.getAudioTracks()) {
				track.enabled = false;
			}
		}
		setMicOn(false);
		setIsSpeaking(false);
		socket.emit(StreamServiceMsg.MIC_STATE, false);
		socket.emit(StreamServiceMsg.SPEAKING_STATE, false);
	};

	const toggleSpeaker = () => {
		const next = !speakerOn;
		setSpeakerOn(next);
		for (const audio of Object.values(audioElsRef.current)) {
			audio.muted = !next;
		}
		socket.emit(StreamServiceMsg.SPEAKER_STATE, next);
	};

	useEffect(() => {
		return () => {
			if (analyserTimerRef.current) clearInterval(analyserTimerRef.current);
			for (const track of streamRef.current?.getTracks() ?? []) {
				track.stop();
			}
			for (const peer of Object.values(peersRef.current)) {
				peer.destroy();
			}
		};
	}, []);

	const speakingNames = Object.entries(users)
		.filter(([cid]) =>
			cid === myCustomId ? isSpeaking : remoteSpeaking[cid],
		)
		.map(([, name]) => name.split(" ")[0]);

	return (
		<div className="flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#121620] px-2 py-0.5 shadow-sm">
			<Button
				size="sm"
				variant={micOn ? "default" : "ghost"}
				onClick={() => (micOn ? stopMic() : void startMic())}
				className={`h-6 px-2 text-xs font-['Cinzel',serif] tracking-wider transition ${
					micOn
						? isSpeaking
							? "bg-[#D4AF37] text-[#0B0D12] ring-2 ring-[#F0CE68] shadow-[0_0_12px_rgba(212,175,55,0.5)]"
							: "bg-[#D4AF37]/20 text-[#F0CE68]"
						: "text-[#E6DEC8]/60 hover:text-[#E6DEC8]"
				}`}
				title={micOn ? "Mute Huddle Mic" : "Unmute Huddle Mic"}
			>
				{micOn ? (
					<Mic className="mr-1 size-3.5 text-[#0B0D12]" />
				) : (
					<MicOff className="mr-1 size-3.5" />
				)}
				<span className="hidden md:inline">{micOn ? "Olympus Live" : "Huddle"}</span>
			</Button>

			<Button
				size="sm"
				variant="ghost"
				onMouseDown={() => {
					setPttActive(true);
					void startMic();
				}}
				onMouseUp={() => {
					setPttActive(false);
					stopMic();
				}}
				onMouseLeave={() => {
					if (pttActive) {
						setPttActive(false);
						stopMic();
					}
				}}
				className={`h-6 px-2 text-[10.5px] font-mono ${
					pttActive ? "bg-[#F97316]/30 text-[#F97316] ring-1 ring-[#F97316]" : "text-[#E6DEC8]/50 hover:text-[#E6DEC8]"
				}`}
				title="Hold for Push-to-Talk"
			>
				<Radio className="mr-1 size-3" />
				PTT
			</Button>

			<Button
				size="icon"
				variant="ghost"
				className="size-6 text-[#E6DEC8]/60 hover:text-[#E6DEC8]"
				onClick={toggleSpeaker}
				title={speakerOn ? "Mute Audio Output" : "Unmute Audio Output"}
			>
				{speakerOn ? (
					<Volume2 className="size-3.5 text-[#D4AF37]" />
				) : (
					<VolumeX className="size-3.5 text-red-400" />
				)}
			</Button>

			{speakingNames.length > 0 && (
				<span className="hidden items-center gap-1 text-[11px] font-semibold text-[#34D399] lg:flex">
					<span className="size-1.5 animate-pulse rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399]" />
					{speakingNames.join(", ")}
				</span>
			)}

			{Object.values(remoteMic).filter(Boolean).length > 0 &&
				speakingNames.length === 0 && (
					<span className="hidden text-[11px] text-[#E6DEC8]/50 lg:inline">
						{Object.values(remoteMic).filter(Boolean).length} in huddle
					</span>
				)}
		</div>
	);
}
