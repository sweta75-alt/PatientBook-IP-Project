export const formatDate = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

export const formatDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";

export const timeAgo = (iso) => {
  if (!iso) return "—";
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso)) / 1000));

  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return formatDate(iso);
};

export const OWNER_LABELS = {
  Self: "Patient's own number",
  Parent: "Parent / guardian's number",
  Spouse: "Spouse's number",
  Child: "Child's number",
  Sibling: "Sibling's number",
  Relative: "Other relative's number",
};
