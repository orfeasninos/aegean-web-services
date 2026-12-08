// Writes the JSON-LD blocks into each page, between <!-- jsonld:start --> and <!-- jsonld:end -->.
// Every value comes from data/site.json. One <script> per entity, tied together by @id.
// Run with `npm run build` after editing data/site.json, and commit the updated HTML.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = JSON.parse(await readFile(path.join(root, 'data/site.json'), 'utf8'));
const { ids, organization: org } = site;
const ref = (id) => ({ '@id': id });

// ---- Entities on every page ----
const organization = {
  '@type': 'Organization',
  '@id': ids.organization,
  name: org.name,
  alternateName: org.alternateName,
  url: site.siteUrl,
  logo: {
    '@type': 'ImageObject',
    '@id': ids.logo,
    url: org.logo.url,
    contentUrl: org.logo.url,
    width: org.logo.width,
    height: org.logo.height,
    caption: org.name,
  },
  image: org.image,
  email: org.email,
  description: org.description,
  slogan: org.slogan,
  founder: ref(ids.founder),
  subOrganization: ref(ids.milosGuide),
  sameAs: org.sameAs,
  knowsLanguage: org.knowsLanguage,
  knowsAbout: org.knowsAbout,
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'customer service',
    email: org.email,
    url: org.contactUrl,
    availableLanguage: org.availableLanguage,
  },
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Υπηρεσίες',
    itemListElement: site.services.map((s) => ({
      '@type': 'Offer',
      itemOffered: {
        '@type': 'Service',
        '@id': `${site.siteUrl}#service-${s.slug}`,
        name: s.name,
        serviceType: s.serviceType,
        description: s.description,
        provider: ref(ids.organization),
      },
    })),
  },
  subjectOf: ref(ids.portfolio),
};

const founder = {
  '@type': 'Person',
  '@id': ids.founder,
  name: site.founder.name,
  worksFor: ref(ids.organization),
};

const website = (lang) => ({
  '@type': 'WebSite',
  '@id': ids.website,
  url: site.siteUrl,
  name: site.website.name,
  description: site.website.description,
  inLanguage: lang,
  publisher: ref(ids.organization),
});

// Minimal reference only; milos.guide describes itself.
const milosGuide = {
  '@type': 'Organization',
  '@id': ids.milosGuide,
  name: site.milosGuide.name,
  url: site.milosGuide.url,
};

// ---- Home page only ----
const home = site.home;
const homePage = {
  '@type': 'WebPage',
  '@id': ids.webpage,
  url: site.siteUrl,
  name: home.name,
  description: home.description,
  inLanguage: site.inLanguage,
  isPartOf: ref(ids.website),
  about: ref(ids.organization),
  primaryImageOfPage: { '@type': 'ImageObject', url: org.image },
  dateModified: home.dateModified,
  hasPart: home.sections.map((s) => ({
    '@type': 'WebPageElement',
    name: s.name,
    url: site.siteUrl + s.anchor,
  })),
  potentialAction: {
    '@type': 'CommunicateAction',
    name: 'Επικοινωνία',
    target: org.contactUrl,
  },
};

const portfolio = {
  '@type': 'ItemList',
  '@id': ids.portfolio,
  name: 'Έργα',
  numberOfItems: site.portfolio.length,
  itemListElement: site.portfolio.map((p, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    item: {
      '@type': 'WebSite',
      name: p.name,
      url: p.url,
      description: p.description,
      image: p.image,
      inLanguage: p.inLanguage,
      genre: p.genre,
      locationCreated: p.locationCreated && { '@type': 'Place', name: p.locationCreated },
      about: p.about && { '@type': 'Place', name: p.about },
      creator: ref(ids.organization),
    },
  })),
};

// ---- Pages ----
// The site is Greek-only for now. A future /en/ page goes here with lang 'en'.
const common = (lang) => [organization, founder, website(lang), milosGuide];
const pages = [
  { file: 'index.html', lang: 'el', entities: [...common('el'), homePage, portfolio] },
];

// ---- Render ----
const START = '<!-- jsonld:start -->';
const END = '<!-- jsonld:end -->';
const INDENT = '  ';

const block = (entity) => {
  // JSON.stringify drops undefined fields; "<\/" keeps a stray "</script>" from closing the tag.
  const json = JSON.stringify({ '@context': 'https://schema.org', ...entity }, null, 2)
    .replace(/<\//g, '<\\/')
    .replace(/\n/g, `\n${INDENT}`);
  return `${INDENT}<script type="application/ld+json">\n${INDENT}${json}\n${INDENT}</script>`;
};

for (const page of pages) {
  const ids = page.entities.map((e) => e['@id']);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dupes.length) throw new Error(`${page.file}: duplicate @id ${dupes.join(', ')}`);

  const file = path.join(root, page.file);
  const html = await readFile(file, 'utf8');
  const start = html.indexOf(START);
  const end = html.indexOf(END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`${page.file}: missing ${START} / ${END} markers`);
  }
  const body = page.entities.map(block).join('\n');
  const out = `${html.slice(0, start + START.length)}\n${body}\n${INDENT}${html.slice(end)}`;
  if (out !== html) await writeFile(file, out);
  console.log(`${page.file}: ${page.entities.length} JSON-LD blocks (${out === html ? 'unchanged' : 'updated'})`);
}
