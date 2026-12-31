import { describe, expect, it } from "@jest/globals";
import { cssUrl, escapeHtml } from "./Html.js";

describe("Html", () => {
  describe("escapeHtml", () => {
    it("escapes characters with a meaning in HTML", () => {
      expect(escapeHtml(`<b title="a" id='b'>Tom & Jerry</b>`))
        .toBe("&lt;b title=&quot;a&quot; id=&#39;b&#39;&gt;Tom &amp; Jerry&lt;/b&gt;");
    });

    it("returns text for numbers and missing values", () => {
      expect(escapeHtml(0)).toBe("0");
      expect(escapeHtml(null)).toBe("");
      expect(escapeHtml(undefined)).toBe("");
    });
  });

  describe("cssUrl", () => {
    it("quotes the URL, so that spaces and brackets are allowed", () => {
      expect(cssUrl("/local/my photo (1).jpg")).toBe('url("/local/my photo (1).jpg")');
    });

    it("keeps a URL from ending the declaration", () => {
      expect(cssUrl('/a"); color: red; x: url("\\')).toBe('url("/a%22); color: red; x: url(%22%5C")');
    });
  });
});
