import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	reactCompiler: true,
	allowedDevOrigins: ["10.25.60.109"],
	images: {
		remotePatterns: [
			{
				protocol: "https",
				hostname: "avatars.githubusercontent.com",
			},
		],
	},
};

export default nextConfig;
