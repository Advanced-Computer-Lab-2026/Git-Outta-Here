function isValidUniversityEmail(email) {
  const pattern = /^[a-zA-Z0-9._%+-]+@(?:[a-zA-Z0-9-]+\.)*(?:edu|university\.edu)$/;
  return pattern.test(email);
}

module.exports = isValidUniversityEmail;
