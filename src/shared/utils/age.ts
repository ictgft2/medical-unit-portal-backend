export function calculateAge(
  dateOfBirth: string,
  asOfDate = new Date(),
): number {
  const [birthYear, birthMonth, birthDay] = dateOfBirth.split('-').map(Number);
  const birthDate = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) ||
    Number.isNaN(birthDate.getTime()) ||
    birthDate.toISOString().slice(0, 10) !== dateOfBirth
  ) {
    throw new RangeError('Date of birth must be a valid YYYY-MM-DD date');
  }

  const todayYear = asOfDate.getUTCFullYear();
  const todayMonth = asOfDate.getUTCMonth() + 1;
  const todayDay = asOfDate.getUTCDate();
  const hasHadBirthday =
    todayMonth > birthMonth ||
    (todayMonth === birthMonth && todayDay >= birthDay);
  return todayYear - birthYear - (hasHadBirthday ? 0 : 1);
}
