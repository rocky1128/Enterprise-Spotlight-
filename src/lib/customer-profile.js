export function sanitizeCustomerProfile(profile) {
  if (!profile) return null;

  const { password_hash, ...safeProfile } = profile;
  return safeProfile;
}
