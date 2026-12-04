export const corsOrigin = (
  origin: string | undefined,
  callback: (error: Error | null, allow?: boolean) => void,
) => {
  const allowed = (process.env.FRONTEND_URL ?? 'http://localhost:3000')
    .split(',')
    .map((value) => value.trim());
  callback(null, !origin || allowed.includes(origin));
};
