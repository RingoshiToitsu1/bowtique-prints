// Every in-site link goes through here, so the site also works in a subfolder,
// like the GitHub viewing link (…github.io/bowtique-prints/).
export const to = (path) => import.meta.env.BASE_URL.replace(/\/$/, "") + path;
