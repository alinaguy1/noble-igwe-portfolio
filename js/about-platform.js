import { sanityClient } from './lib/sanity.js';

const root = document.querySelector('#about-milestone-grid');
const section = document.querySelector('#about-milestones');

if (root) {
  try {
    const data = await sanityClient.fetch(
      `*[_type == "contentItem" &&
        contentType == "milestone" &&
        status == "published"]
        | order(sortOrder asc, itemDate desc) {
          title,
          excerpt,
          body,
          itemDate,
          category
        }`,
    );

    if (data?.length) {
      root.replaceChildren(
        ...data.map((item) => {
          const card = document.createElement('article');
          card.className = 'platform-card';

          const meta = document.createElement('div');
          meta.className = 'platform-card-meta';

          const small = document.createElement('small');
          small.textContent = [
            item.category,
            item.itemDate
              ? new Date(item.itemDate).toLocaleDateString('en-GB')
              : '',
          ].filter(Boolean).join(' / ');

          const heading = document.createElement('h2');
          heading.textContent = item.title || '';

          const paragraph = document.createElement('p');
          paragraph.textContent = item.body || item.excerpt || '';

          meta.append(small, heading, paragraph);
          card.append(meta);

          return card;
        }),
      );

      if (section) section.hidden = false;
    } else if (section) {
      section.hidden = true;
    }
  } catch (error) {
    console.error('Could not load About milestones:', error);
    if (section) section.hidden = true;
  }
}