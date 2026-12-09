
import { sharedQuery } from '../lib/data-cache.js';
import { sanityClient } from '../lib/sanity.js';

const fetchSanity = async (query) => {
  try {
    return {
      data: await sanityClient.fetch(query),
      error: null,
    };
  } catch (error) {
    return {
      data: null,
      error,
    };
  }
};

export const fetchSiteSettings = () =>
  sharedQuery(
    'site_settings',
    () => fetchSanity(
      `*[_type == "siteSetting"]{ "key": key, "value": value }`
    )
  );

export const fetchExperience = () =>
  sharedQuery(
    'experience',
    () => fetchSanity(
      `*[_type == "experience"] | order(sortOrder asc) {
        company,
        role,
        "period_label": periodLabel,
        description,
        tag,
        "sort_order": sortOrder
      }`
    )
  );

export const fetchSkills = () =>
  sharedQuery(
    'skills',
    () => fetchSanity(
      `*[_type == "skill"] | order(sortOrder asc) {
        kind,
        title,
        description,
        "sort_order": sortOrder,
        "is_visible": isVisible
      }`
    )
  );

export const fetchVisibleTools = () =>
  sharedQuery(
    'tools',
    () => fetchSanity(
      `*[_type == "tool" && isVisible == true] | order(sortOrder asc) {
        name,
        "skill_category": skillCategory,
        "sort_order": sortOrder,
        "is_visible": isVisible
      }`
    )
  );

export async function fetchPublicSiteContent() {
  const [settings, experience, skills, tools] = await Promise.all([
    fetchSiteSettings(),
    fetchExperience(),
    fetchSkills(),
    fetchVisibleTools(),
  ]);

  return { settings, experience, skills, tools };
}
