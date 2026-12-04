const ALLOWED_ORIGINS = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const VERCEL_DEPLOYMENT_PATTERN =
  /^https:\/\/(?:renkei|codeconnect-client)(?:-[a-zA-Z0-9-]+)*\.vercel\.app$/;

const isVercelDeployment = (origin: string): boolean => {
  return VERCEL_DEPLOYMENT_PATTERN.test(origin);
};

const getAllowedOrigin = (origin: string | undefined): string => {
  if (process.env.NODE_ENV === "production" && !origin) {
    return ALLOWED_ORIGINS[0] || "http://localhost:3000";
  }

  if (!origin) {
    return "*";
  }

  const normalizedOrigin = origin.replace(/\/+$/, "");
  if (
    ALLOWED_ORIGINS.includes(normalizedOrigin) ||
    isVercelDeployment(normalizedOrigin)
  ) {
    return origin;
  }

  return ALLOWED_ORIGINS[0] || "http://localhost:3000";
};

const getCorsHeaders = (origin: string | undefined) => ({
  "Access-Control-Allow-Origin": getAllowedOrigin(origin),
  "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Credentials": "true",
  Vary: "Origin",
});

export { ALLOWED_ORIGINS, getCorsHeaders, isVercelDeployment };
