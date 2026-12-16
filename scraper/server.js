const express = require("express");
const { PrismaClient } = require("@prisma/client");
const { scrapeGoogleMaps } = require("./gmaps-scraper");

const app = express();
const prisma = new PrismaClient();

app.use(express.json());

app.get("/health", async (_, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", db: "connected" });
  } catch (err) {
    res.status(500).json({ status: "error", db: err.message });
  }
});

app.post("/scrape", async (req, res) => {
  try {
    const {
      city = "Coimbatore",
      category = "clinic",
      localities = "",
      target_leads = 50,
      only_without_website = true,
    } = req.body;

    const leads = await scrapeGoogleMaps({
      city,
      category,
      localities,
      targetLeads: Number(target_leads),
      onlyWithoutWebsite:
        only_without_website === true ||
        only_without_website === "true" ||
        String(only_without_website).startsWith("Yes"),
    });

    // Upsert each lead into PostgreSQL via Prisma
    await prisma.$transaction(
      leads.map((lead) => {
        const parsedRating = parseFloat(lead.rating);
        const parsedReviews = parseInt(lead.reviews_count, 10);

        return prisma.lead.upsert({
          where: { googleMapsUrl: lead.google_maps_url },
          update: {
            businessName: lead.business_name,
            category: lead.category || category,
            city: lead.city || city,
            area: lead.area || null,
            phone: lead.phone || null,
            email: lead.email || null,
            address: lead.address || null,
            rating: Number.isNaN(parsedRating) ? null : parsedRating,
            reviewsCount: Number.isNaN(parsedReviews) ? 0 : parsedReviews,
            website: lead.website || "NONE",
          },
          create: {
            businessName: lead.business_name,
            category: lead.category || category,
            city: lead.city || city,
            area: lead.area || null,
            phone: lead.phone || null,
            email: lead.email || null,
            address: lead.address || null,
            rating: Number.isNaN(parsedRating) ? null : parsedRating,
            reviewsCount: Number.isNaN(parsedReviews) ? 0 : parsedReviews,
            website: lead.website || "NONE",
            googleMapsUrl: lead.google_maps_url,
          },
        });
      })
    );

    res.json({ count: leads.length, saved_to_db: true, leads });
  } catch (err) {
    console.error("Scrape or DB error:", err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = 3333;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Maps Scraper API listening on http://0.0.0.0:${PORT}`);
});