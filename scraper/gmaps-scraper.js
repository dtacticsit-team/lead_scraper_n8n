const { chromium } = require("playwright");

async function scrapeGoogleMaps({
  city = "Coimbatore",
  category = "clinic",
  localities = "",
  targetLeads = 50,
  onlyWithoutWebsite = true,
}) {
  const areaList = localities
    ? localities
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean)
    : [""];

  const browser = await chromium.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    locale: "en-US",
  });

  const page = await context.newPage();
  const collected = [];
  const seenUrls = new Set();

  try {
    for (const area of areaList) {
      if (collected.length >= targetLeads) break;

      const query = [category, area, city].filter(Boolean).join(" ");
      const searchUrl = `https://www.google.com/maps/search/${encodeURIComponent(query)}`;

      await page.goto(searchUrl, {
        waitUntil: "domcontentloaded",
        timeout: 45000,
      });
      await page.waitForTimeout(3000);

      // Scroll the results feed to load place links
      const feedSelector = 'div[role="feed"]';
      const hasFeed = await page.locator(feedSelector).count();

      if (hasFeed > 0) {
        let previousCount = 0;
        let stagnantRounds = 0;

        while (stagnantRounds < 4) {
          const placeLinks = await page
            .locator('a[href*="/maps/place/"]')
            .evaluateAll((els) =>
              Array.from(new Set(els.map((el) => el.href.split("?")[0])))
            );

          if (placeLinks.length >= targetLeads * 2) break;

          if (placeLinks.length === previousCount) {
            stagnantRounds++;
          } else {
            stagnantRounds = 0;
            previousCount = placeLinks.length;
          }

          await page.locator(feedSelector).evaluate((el) => {
            el.scrollTop = el.scrollHeight;
          });
          await page.waitForTimeout(2000);
        }
      }

      const candidateUrls = await page
        .locator('a[href*="/maps/place/"]')
        .evaluateAll((els) =>
          Array.from(new Set(els.map((el) => el.href.split("?")[0])))
        );

      for (const placeUrl of candidateUrls) {
        if (collected.length >= targetLeads) break;
        if (seenUrls.has(placeUrl)) continue;
        seenUrls.add(placeUrl);

        try {
          await page.goto(placeUrl, {
            waitUntil: "domcontentloaded",
            timeout: 30000,
          });
          await page.waitForTimeout(2000);

          const details = await page.evaluate(() => {
            const nameEl = document.querySelector("h1.DUwDvf");
            const businessName = nameEl ? nameEl.textContent.trim() : "";

            const websiteEl = document.querySelector(
              'a[data-item-id="authority"]'
            );
            const website = websiteEl ? websiteEl.href.trim() : "";

            const phoneBtn = document.querySelector(
              'button[data-item-id^="phone:tel:"]'
            );
            let phone = "";
            if (phoneBtn) {
              const rawId = phoneBtn.getAttribute("data-item-id") || "";
              phone = rawId.replace("phone:tel:", "").trim();
            }

            const addressBtn = document.querySelector(
              'button[data-item-id="address"]'
            );
            const address = addressBtn
              ? addressBtn.textContent.replace(/^[^\w\d]+/, "").trim()
              : "";

            const ratingEl = document.querySelector(
              'div.F7nice span[aria-hidden="true"]'
            );
            const rating = ratingEl ? ratingEl.textContent.trim() : "";

            const reviewsEl = document.querySelector(
              'div.F7nice span[aria-label*="review"]'
            );
            const reviewsCount = reviewsEl
              ? reviewsEl.textContent.replace(/[^\d]/g, "")
              : "0";

            const mailtoEl = document.querySelector('a[href^="mailto:"]');
            const mapEmail = mailtoEl
              ? mailtoEl.getAttribute("href").replace(/^mailto:/i, "").split("?")[0].trim()
              : "";

            return {
              businessName,
              website,
              phone,
              email: mapEmail,
              address,
              rating,
              reviewsCount,
            };
          });

          if (!details.businessName) continue;
          if (onlyWithoutWebsite && details.website) continue;

          let email = details.email || "";
          if (!email && details.website) {
            email = await extractEmailFromWebsite(details.website);
          }

          collected.push({
            business_name: details.businessName,
            category,
            city,
            area: area || "All",
            phone: details.phone || "N/A",
            email: email || "",
            address: details.address || "N/A",
            rating: details.rating || "",
            reviews_count: details.reviewsCount || "0",
            website: details.website || "NONE",
            google_maps_url: placeUrl,
          });
        } catch (placeErr) {
          console.warn(`Skipping place ${placeUrl}: ${placeErr.message}`);
        }
      }
    }
  } finally {
    await browser.close();
  }

  return collected;
}

async function extractEmailFromWebsite(url) {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!res.ok) return "";
    const html = await res.text();
    const mailtoMatch = html.match(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
    if (mailtoMatch) return mailtoMatch[1].toLowerCase();

    const matches = html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
    const ignored = /\.(png|jpe?g|gif|svg|webp|css|js)$|@(example\.com|sentry\.io|wixpress\.com)/i;
    const valid = matches.find((m) => !ignored.test(m));
    return valid ? valid.toLowerCase() : "";
  } catch {
    return "";
  }
}

module.exports = { scrapeGoogleMaps };