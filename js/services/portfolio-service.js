import { sanityClient } from '../lib/sanity.js';

const projectFields = `
  "id": legacyId,
  title,
  "slug": slug.current,
  "category": categorySlug,
  year,
  client,
  description,
  "image_url": imageUrl,
  "gallery_urls": galleryUrls,
  featured,
  published,
  "is_selected": isSelected,
  role,
  tools,
  "project_url": projectUrl,
  "display_mode": displayMode,
  "case_study_enabled": caseStudyEnabled,
  "case_study_overview": caseStudyOverview,
  "case_study_challenge": caseStudyChallenge,
  "case_study_approach": caseStudyApproach,
  "case_study_process": caseStudyProcess,
  "case_study_outcome": caseStudyOutcome,
  "design_settings": designSettings,
  "sort_order": sortOrder,
  "created_at": createdAt
`;

const categoryFields = `
  "id": legacyId,
  name,
  "slug": slug.current,
  blurb,
  fit,
  "sort_order": sortOrder,
  "design_settings": designSettings
`;

async function result(query, params = {}) {
  try {
    return { data: await sanityClient.fetch(query, params), error: null };
  } catch (error) {
    return { data: null, error };
  }
}

export const fetchPortfolioData = async () => {
  const [categories, projects] = await Promise.all([
    result(`*[_type == "category"] | order(sortOrder asc) {${categoryFields}}`),
    result(`*[_type == "portfolioProject" && published == true] | order(sortOrder asc, createdAt desc) {${projectFields}}`),
  ]);

  return { categories, projects };
};

export const fetchProjectById = (id) =>
  result(
    `*[_type == "portfolioProject" && legacyId == $id && published == true][0] {
      ${projectFields},
      "category_details": category->{
        name,
        fit,
        "design_settings": designSettings
      }
    }`,
    { id: String(id) },
  );

export const fetchFeaturedProjects = () =>
  result(
    `*[_type == "portfolioProject" && published == true && (isSelected == true || featured == true)]
      | order(sortOrder asc, createdAt desc)[0...6] {
      ${projectFields}
    }`,
  );

export const searchPortfolioProjects = (term) =>
  result(
    `*[_type == "portfolioProject" && published == true &&
      (title match $term || description match $term || categorySlug match $term)]
      [0...20] {
        "id": legacyId,
        title,
        description,
        "category": categorySlug
      }`,
    { term: `*${String(term).trim()}*` },
  );