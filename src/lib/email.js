export function isGmailAddress(email) {
  const e = String(email || "").trim().toLowerCase();
  return e.endsWith("@gmail.com") || e.endsWith("@student.dmmmsu.edu.ph");
}
