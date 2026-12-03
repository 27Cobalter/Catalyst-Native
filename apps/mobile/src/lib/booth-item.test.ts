import { fetchBoothItem, isShopAuthorId, parseBoothItemId, toBoothItem } from "./booth-item";

const json = {
  id: 6538026,
  name: "オリジナル3Dモデル『ミルティナ』",
  url: "https://dolosart.booth.pm/items/6538026",
  shop: { name: "DOLOS art", subdomain: "dolosart", url: "https://dolosart.booth.pm/" },
  category: { id: 208, name: "3Dキャラクター", parent: { name: "3Dモデル" } },
};

describe("parseBoothItemId", () => {
  it.each([
    "https://booth.pm/ja/items/6538026",
    "https://booth.pm/en/items/6538026",
    "https://booth.pm/zh-tw/items/6538026",
    "https://booth.pm/items/6538026",
    "https://dolosart.booth.pm/items/6538026",
    "https://booth.pm/ja/items/6538026?utm_source=x",
    "https://booth.pm/ja/items/6538026#variations",
    "booth.pm/ja/items/6538026",
    "  https://booth.pm/ja/items/6538026  ",
  ])("%s から商品 ID を取り出す", (url) => {
    expect(parseBoothItemId(url)).toBe("6538026");
  });

  it.each([
    "",
    "https://dolosart.booth.pm/",
    "https://booth.pm/ja/items/",
    "https://booth.pm/ja/items/123abc",
    "https://example.com/booth.pm/items/1",
    "https://notbooth.pm/items/1",
  ])("%s は商品ページではない", (url) => {
    expect(parseBoothItemId(url)).toBeNull();
  });
});

describe("toBoothItem", () => {
  it("URL はサーバーに保存されている形に揃え、カテゴリから種類を推し量る", () => {
    expect(toBoothItem("6538026", json)).toEqual({
      name: "オリジナル3Dモデル『ミルティナ』",
      url: "https://booth.pm/ja/items/6538026",
      shop: { name: "DOLOS art", subdomain: "dolosart", url: "https://dolosart.booth.pm/" },
      type: "avatar",
    });
  });

  it("種類に当たらないカテゴリでは種類を入れない", () => {
    expect(toBoothItem("1", { ...json, category: { name: "3Dテクスチャ" } })).not.toHaveProperty("type");
    expect(toBoothItem("1", { ...json, category: { name: "constructor" } })).not.toHaveProperty("type");
  });

  it("アイテム名の上限を超える名前は切り詰める", () => {
    expect(toBoothItem("1", { ...json, name: "あ".repeat(200) })?.name).toHaveLength(128);
    // 128 単位目が絵文字の前半なら、片割れを残さない
    expect(toBoothItem("1", { ...json, name: `${"あ".repeat(127)}🎀` })?.name).toBe("あ".repeat(127));
  });

  it("名前やショップが無ければ null", () => {
    expect(toBoothItem("1", { ...json, name: " " })).toBeNull();
    expect(toBoothItem("1", { ...json, shop: { ...json.shop, subdomain: undefined } })).toBeNull();
    // ショップの URL はサブドメインから組み立てるので、無くても取り込める
    expect(toBoothItem("1", { ...json, shop: { ...json.shop, url: undefined } })?.shop.url).toBe(
      "https://dolosart.booth.pm/",
    );
    expect(toBoothItem("1", { name: "x" })).toBeNull();
    expect(toBoothItem("1", null)).toBeNull();
  });
});

describe("isShopAuthorId", () => {
  it.each(["dolosart", "DolosArt", "https://dolosart.booth.pm/", "https://dolosart.booth.pm", "dolosart.booth.pm"])(
    "%s は dolosart のショップ",
    (id) => {
      expect(isShopAuthorId(id, "dolosart")).toBe(true);
    },
  );

  it.each(["dolosart2", "https://dolosart2.booth.pm/", "https://dolosart.booth.pm/items/1"])("%s は別物", (id) => {
    expect(isShopAuthorId(id, "dolosart")).toBe(false);
  });
});

describe("fetchBoothItem", () => {
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;

  afterAll(() => {
    global.fetch = originalFetch;
  });

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  it("商品ページの JSON を取る", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => json });

    await expect(fetchBoothItem("6538026")).resolves.toMatchObject({ name: json.name, type: "avatar" });
    expect(fetchMock).toHaveBeenCalledWith("https://booth.pm/ja/items/6538026.json", expect.anything());
  });

  it("見つからない・通信に失敗したときは null", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({}) });
    await expect(fetchBoothItem("1")).resolves.toBeNull();

    fetchMock.mockRejectedValueOnce(new Error("network"));
    await expect(fetchBoothItem("1")).resolves.toBeNull();
  });
});
