export interface UserProfile {
  id?: number;
  user_id?: string;
  name?: string;
  email?: string;
  phone_number?: string;
  rank?: string;
  position?: string;
  program_office?: string;
  place_of_birth?: string;
  date_of_birth?: string;
  home_address?: string;
  telephone?: string;
  civil_status?: string;
  profile_picture?: string;
  // Undergraduate fields
  undergraduate_degree?: string;
  undergraduate_major_minor?: string;
  undergraduate_school?: string;
  undergraduate_year_graduated?: string;
  undergraduate_awards?: string;
  undergraduate_special_order?: string;
  // Graduate fields
  graduate_degree?: string;
  graduate_major_minor?: string;
  graduate_school?: string;
  graduate_year_graduated?: string;
  graduate_awards?: string;
  graduate_special_order?: string;
  // Post Graduate fields
  post_graduate_degree?: string;
  post_graduate_major_minor?: string;
  post_graduate_school?: string;
  post_graduate_year_graduated?: string;
  post_graduate_awards?: string;
  post_graduate_special_order?: string;
  // Additional fields
  additional_notes?: string;
  // Dynamic arrays
  qualifications?: any[];
  teaching_fsuu?: any[];
  teaching_outside?: any[];
  professional_experience?: any[];
  examinations_passed?: any[];
  productive_scholarships?: any[];
  seminars_training?: any[];
  honors_awards?: any[];
  professional_organizations?: any[];
  scholarship_activities?: any[];
  paper_presentations?: any[];
  publications?: any[];
  community_on_campus?: any[];
  community_off_campus?: any[];
  subjects_taught?: any[];
  short_courses?: any[];
  // Semester and School Year
  semester?: string;
  school_year?: string;
  // Hyperlink settings
  undergraduate_degree_hyperlink?: string;
  graduate_degree_hyperlink?: string;
  post_graduate_degree_hyperlink?: string;
  // Linked version ids for preview links
  undergraduate_linkedVersionId?: string;
  graduate_linkedVersionId?: string;
  post_graduate_linkedVersionId?: string;
  created_at?: string;
  updated_at?: string;
} 