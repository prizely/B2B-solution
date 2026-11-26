# Template layout

The website starts with eight bilingual pages. About us includes the Contact section and inquiry form. In the dashboard, choose **About us** to edit the introduction and photo, or **Contact** to edit the contact section. Both previews open the combined page. Brand, introductory text, body content, policy text and images are empty. Page names, navigation and form labels remain available. Empty text and image fields can be filled through the dashboard.

## Edit in the dashboard

- Open the dashboard to edit the homepage, or choose **Pages / 頁面** to switch. Click text or a photo on the canvas. The **Edit / 編輯** panel also lists the editable fields. Empty areas have labels inside the editor.
- For a new page, choose **New page / 新增頁面**. The illustrated layout includes a headline, introduction, photo and button. The article layout includes a headline and body text. The first draft save creates editable fields and assigns a page address.
- For a new photo, choose **Upload an image / 上傳圖片** from the dashboard. In the page editor, use **Choose from media library / 從媒體庫選擇圖片**, select the photo and add its description. You can leave an image slot empty.
- For changes shared by every page, choose **Update site information / 更新網站資訊**. Edit the site name, logo, navigation, footer and contact links there.
- For event listings, choose **New Event / 新增活動** and fill in the date, cover photo and both translations.

Existing pages save private drafts automatically. Choose **Preview / 預覽** to check the saved draft and **Publish / 發佈** to update the public site. Shared settings and event records use their own **Save Draft** and **Publish changes** controls. The [editor walkthrough and practice exercise](README.md#edit-and-publish) covers both languages.

## Starter layouts in the repository

- [Page layouts and shared navigation](src/content/reference/template.ts)
- [Bilingual defaults and form labels](src/content/fixtures.ts)
- [Responsive styles](public/reference/integration.css)
- [Event cards and detail pages](src/content/reference/website-events.ts)

The database stores published pages and saved drafts. Editing a starter file changes future seed data and the static template preview. To update an existing published page, edit its record in the dashboard.
