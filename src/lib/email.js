export function isGmailAddress(email) {
  return typeof email === 'string' && /^[^\s@]+@gmail\.com$/i.test(email.trim())
}
