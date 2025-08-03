export interface UserProfile {
  id?: number;
  userId?: string;
  name?: string;
  email?: string;
  phoneNumber?: string;
  rankPosition?: string;
  rank?: string;
  position?: string;
  programOffice?: string;
  placeOfBirth?: string;
  dateOfBirth?: string;
  homeAddress?: string;
  telephone?: string;
  civilStatus?: string;
  profilePicture?: string;
  // Undergraduate fields
  undergraduateDegree?: string;
  undergraduateMajorMinor?: string;
  undergraduateSchool?: string;
  undergraduateYearGraduated?: string;
  undergraduateAwards?: string;
  undergraduateSpecialOrder?: string;
  // Graduate fields
  graduateDegree?: string;
  graduateMajorMinor?: string;
  graduateSchool?: string;
  graduateYearGraduated?: string;
  graduateAwards?: string;
  graduateSpecialOrder?: string;
  // Other Qualifications fields
  otherQualification1Title?: string;
  otherQualification1School?: string;
  otherQualification1Year?: string;
  otherQualification2Title?: string;
  otherQualification2School?: string;
  otherQualification2Year?: string;
  otherQualification3Title?: string;
  otherQualification3School?: string;
  otherQualification3Year?: string;
  createdAt?: string;
  updatedAt?: string;
} 