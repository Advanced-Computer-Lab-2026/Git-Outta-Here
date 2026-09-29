export function formatCurrency(amount, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
}

export function formatGPA(gpa) {
  return Number(gpa).toFixed(2);
}
