import { RoomServiceMsg, StreamServiceMsg } from "@/types/message";
import { useEffect, useRef } from "react";
import type Peer from "simple-peer";

import { storage } from "@/lib/services/storage";
import { getSocket } from "@/lib/socket";

import { cleanupPeer, createPeer, handleSignal } from "../utils/peer";

interface UseSocketEventsProps {
	peersRef: React.RefObject<Record<string, Peer.Instance>>;
	pendingSignalsRef: React.RefObject<Record<string, Peer.SignalData[]>>;
	setRemoteMicStates: React.Dispatch<
		React.SetStateAction<Record<string, boolean>>
	>;
	setRemoteSpeakerStates: React.Dispatch<
		React.SetStateAction<Record<string, boolean>>
	>;
	setRemoteStreams: React.Dispatch<
		React.SetStateAction<Record<string, MediaStream | null>>
	>;
	speakerOn: boolean;
	streamRef: React.RefObject<MediaStream | null>;
}

export const useSocketEvents = ({
	speakerOn,
	streamRef,
	peersRef,
	pendingSignalsRef,
	setRemoteStreams,
	setRemoteMicStates,
	setRemoteSpeakerStates,
}: UseSocketEventsProps) => {
	const socket = getSocket();

	const speakerOnRef = useRef(speakerOn);
	// eslint-disable-next-line react-hooks/refs
	speakerOnRef.current = speakerOn;

	useEffect(() => {
		socket.emit(StreamServiceMsg.STREAM_READY);
		socket.emit(StreamServiceMsg.SPEAKER_STATE, speakerOnRef.current);

		socket.on(StreamServiceMsg.USER_READY, (userID: string) => {
			createPeer(
				userID,
				true,
				streamRef,
				peersRef,
				setRemoteStreams,
				pendingSignalsRef,
			);
			socket.emit(StreamServiceMsg.SPEAKER_STATE, speakerOnRef.current);
		});

		socket.on(StreamServiceMsg.SIGNAL, ({ userID, signal }) => {
			handleSignal(
				signal as Peer.SignalData,
				userID,
				streamRef,
				peersRef,
				setRemoteStreams,
				pendingSignalsRef,
			);
		});

		socket.on(
			StreamServiceMsg.MIC_STATE,
			({ userID, micOn }: { userID: string; micOn: boolean }) => {
				setRemoteMicStates((prev) => ({ ...prev, [userID]: micOn }));
			},
		);

		socket.on(
			StreamServiceMsg.SPEAKER_STATE,
			({ userID, speakersOn }: { userID: string; speakersOn: boolean }) => {
				setRemoteSpeakerStates((prev) => ({ ...prev, [userID]: speakersOn }));
			},
		);

		socket.on(StreamServiceMsg.CAMERA_OFF, (userID: string) => {
			if (userID !== storage.getUserId()) {
				setRemoteStreams((prev) => {
					const newStreams = { ...prev };
					delete newStreams[userID];
					return newStreams;
				});
			}
		});

		socket.on(RoomServiceMsg.LEAVE, (customId: string) => {
			cleanupPeer(customId, peersRef, setRemoteStreams);
			setRemoteMicStates((prev) => {
				const newStates = { ...prev };
				delete newStates[customId];
				return newStates;
			});
			setRemoteSpeakerStates((prev) => {
				const newStates = { ...prev };
				delete newStates[customId];
				return newStates;
			});
		});

		return () => {
			if (streamRef.current) {
				for (const track of streamRef.current.getTracks()) {
					track.stop();
				}
			}

			for (const userID of Object.keys(peersRef.current)) {
				cleanupPeer(userID, peersRef, setRemoteStreams);
			}

			socket.emit(StreamServiceMsg.CAMERA_OFF);

			socket.off(StreamServiceMsg.USER_READY);
			socket.off(StreamServiceMsg.SIGNAL);
			socket.off(StreamServiceMsg.MIC_STATE);
			socket.off(StreamServiceMsg.SPEAKER_STATE);
			socket.off(StreamServiceMsg.CAMERA_OFF);
			socket.off(RoomServiceMsg.LEAVE);
		};
	}, []);

	useEffect(() => {
		socket.emit(StreamServiceMsg.SPEAKER_STATE, speakerOn);
	}, [speakerOn]);
};
