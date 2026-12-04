"use client";

import { useEffect, useRef } from "react";

const TAU = Math.PI * 2;
const STAR_N = 300;
const MAX_MET = 12;

const SIN_RES = 4096;
const SIN_LUT = new Float32Array(SIN_RES + 1);
for (let i = 0; i <= SIN_RES; i++) SIN_LUT[i] = Math.sin((i / SIN_RES) * TAU);

const lsin = (x: number) => {
	const n = (((x % TAU) + TAU) % TAU) * (SIN_RES / TAU);
	const lo = n | 0;
	return SIN_LUT[lo] + (SIN_LUT[lo + 1] - SIN_LUT[lo]) * (n - lo);
};

const NEBULAE = [
	{
		w: 680,
		pos: { top: "-10%", left: "-18%" },
		col: "77,244,255",
		o: 0.05,
		d: "0s",
		dur: 24,
	},
	{
		w: 560,
		pos: { top: "28%", right: "-12%" },
		col: "140,80,255",
		o: 0.07,
		d: "-9s",
		dur: 28,
	},
	{
		w: 460,
		pos: { bottom: "4%", left: "12%" },
		col: "255,70,150",
		o: 0.045,
		d: "-5s",
		dur: 20,
	},
];

const StarCanvas = () => {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;

		const dpr = window.devicePixelRatio || 1;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;

		let raf: number,
			frame = 0,
			W = 0,
			H = 0;

		const stX = new Float32Array(STAR_N);
		const stY = new Float32Array(STAR_N);
		const stR = new Float32Array(STAR_N);
		const stPh = new Float32Array(STAR_N);
		const stSp = new Float32Array(STAR_N);
		const stBa = new Float32Array(STAR_N);

		for (let i = 0; i < STAR_N; i++) {
			stX[i] = Math.random();
			stY[i] = Math.random();
			stR[i] = Math.random() * 1.4 + 0.15;
			stPh[i] = Math.random() * TAU;
			stSp[i] = 0.003 + Math.random() * 0.011;
			stBa[i] = 0.1 + Math.random() * 0.85;
		}

		const mX = new Float32Array(MAX_MET);
		const mY = new Float32Array(MAX_MET);
		const mVx = new Float32Array(MAX_MET);
		const mVy = new Float32Array(MAX_MET);
		const mLi = new Float32Array(MAX_MET);
		const mLn = new Float32Array(MAX_MET);
		const mCy = new Uint8Array(MAX_MET);
		let mN = 0;

		const spawnMeteor = () => {
			if (mN >= MAX_MET) return;
			const i = mN++;
			mX[i] = W + 60;
			mY[i] = Math.random() * H * 0.55;
			mVx[i] = -(8 + Math.random() * 11);
			mVy[i] = 3 + Math.random() * 6;
			mLi[i] = 1;
			mLn[i] = 90 + Math.random() * 150;
			mCy[i] = Math.random() < 0.5 ? 0 : 1;
		};

		const removeMeteor = (i: number) => {
			const last = --mN;
			if (i === last) return;
			mX[i] = mX[last];
			mY[i] = mY[last];
			mVx[i] = mVx[last];
			mVy[i] = mVy[last];
			mLi[i] = mLi[last];
			mLn[i] = mLn[last];
			mCy[i] = mCy[last];
		};

		const resize = () => {
			W = window.innerWidth;
			H = window.innerHeight;
			canvas.width = Math.round(W * dpr);
			canvas.height = Math.round(H * dpr);
			canvas.style.width = W + "px";
			canvas.style.height = H + "px";
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		};
		resize();
		window.addEventListener("resize", resize);

		const draw = () => {
			ctx.clearRect(0, 0, W, H);

			ctx.fillStyle = "rgb(200,225,255)";
			for (let i = 0; i < STAR_N; i++) {
				stPh[i] = (stPh[i] + stSp[i]) % TAU;
				const s = Math.abs(lsin(stPh[i]));
				ctx.globalAlpha = stBa[i] * (0.12 + 0.88 * s ** 1.6);
				ctx.beginPath();
				ctx.arc(stX[i] * W, stY[i] * H, stR[i], 0, TAU);
				ctx.fill();
			}
			ctx.globalAlpha = 1;

			if (frame % 200 === 0 && Math.random() > 0.25) spawnMeteor();

			ctx.lineWidth = 1.6;

			for (let i = mN - 1; i >= 0; i--) {
				mLi[i] -= 0.017;
				if (mLi[i] <= 0) {
					removeMeteor(i);
					continue;
				}

				mX[i] += mVx[i];
				mY[i] += mVy[i];

				const li = mLi[i];
				const col = mCy[i] === 0 ? "77,244,255" : "160,120,255";
				const mag = Math.hypot(mVx[i], mVy[i]);
				const tx = mX[i] - (mVx[i] / mag) * mLn[i];
				const ty = mY[i] - (mVy[i] / mag) * mLn[i];

				const tail = ctx.createLinearGradient(mX[i], mY[i], tx, ty);
				tail.addColorStop(0, `rgba(${col},${li * 0.9})`);
				tail.addColorStop(0.3, `rgba(${col},${li * 0.4})`);
				tail.addColorStop(1, "transparent");
				ctx.beginPath();
				ctx.moveTo(mX[i], mY[i]);
				ctx.lineTo(tx, ty);
				ctx.strokeStyle = tail;
				ctx.stroke();

				const glow = ctx.createRadialGradient(mX[i], mY[i], 0, mX[i], mY[i], 7);
				glow.addColorStop(0, `rgba(${col},${li})`);
				glow.addColorStop(1, "transparent");
				ctx.beginPath();
				ctx.arc(mX[i], mY[i], 7, 0, TAU);
				ctx.fillStyle = glow;
				ctx.fill();
			}

			frame++;
			raf = requestAnimationFrame(draw);
		};

		draw();

		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener("resize", resize);
		};
	}, []);

	return (
		<>
			<canvas
				ref={canvasRef}
				style={{
					position: "fixed",
					inset: 0,
					pointerEvents: "none",
					zIndex: 0,
				}}
			/>

			<div
				style={{
					position: "fixed",
					inset: 0,
					pointerEvents: "none",
					zIndex: 0,
				}}
			>
				{NEBULAE.map(({ w, pos, col, o, d, dur }, i) => (
					<div
						key={i}
						style={{
							position: "absolute",
							width: w,
							height: w,
							...pos,
							borderRadius: "50%",
							background: `radial-gradient(circle, rgba(${col},${o}) 0%, transparent 70%)`,
							filter: "blur(85px)",
							animation: `nebula ${dur}s ease-in-out infinite`,
							animationDelay: d,
						}}
					/>
				))}
			</div>
		</>
	);
};

export default StarCanvas;
