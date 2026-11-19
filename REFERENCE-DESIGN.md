# Template layout

The website starts with nine bilingual pages. Home, About and Solutions provide editable layouts. Events, News, Careers and Milestones provide space for your own content. Contact contains the enquiry form, and Privacy contains a placeholder for your policy.

## Edit in the dashboard

- Open **Site settings** to enter your brand and logo and edit the shared header and footer.
- Open **Pages**, choose a page and language, and expand **Visible page content**. Edit the headline, introduction, link or image slot. Images can be left empty.
- For a page photo, upload it to **Media**, copy the file URL and add it to the page’s image field with a description. The event editor has its own media picker.
- Select **New Event** to publish an event to the English and Traditional Chinese listings. Save both translations, review **Live Preview → Mobile**, then select **Publish changes**.

## Starter layouts in the repository

- [Page layouts and shared navigation](src/content/reference/template.ts)
- [Bilingual defaults and form labels](src/content/fixtures.ts)
- [Responsive styles](public/reference/integration.css)
- [Event cards and detail pages](src/content/reference/website-events.ts)

The database stores published pages and saved drafts. Editing a starter file changes future seed data and the static template preview. To update an existing published page, edit its record in the dashboard.
