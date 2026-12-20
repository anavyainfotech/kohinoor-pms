export const hotelModules = [
  { slug: "housekeeping", label: "Housekeeping", setup: "Connect room status and cleaning assignments." },
  { slug: "maintenance", label: "Maintenance", setup: "Track room repairs and out-of-service dates." },
  { slug: "guests", label: "Guests", setup: "Connect guest profiles and stay history." },
  { slug: "enquiries", label: "Enquiries", setup: "Connect website enquiries and reception follow-ups." },
  { slug: "billing", label: "Billing & Payments", setup: "Set up guest bills, deposits and payment verification." },
  { slug: "banquet", label: "Banquet & Events", setup: "Set up hall availability, event bookings and advances." },
  { slug: "reports", label: "Reports", setup: "Connect reservations and billing to report occupancy and revenue." },
  { slug: "settings", label: "Settings", setup: "Set up hotel details, staff accounts and permissions." },
] as const;
