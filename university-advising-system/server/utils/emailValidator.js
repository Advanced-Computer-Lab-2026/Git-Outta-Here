// Strictly requires the format xxx.xxx@guc.edu.eg

function isValidUniversityEmail(email) {

  const pattern = /^[a-zA-Z0-9._%+-]+\.[a-zA-Z0-9._%+-]+@guc\.edu\.eg$/;
  return pattern.test(email);
  
}

module.exports = isValidUniversityEmail;
