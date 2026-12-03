import {
  CatalystButton,
  CatalystButtonText,
  CatalystDivider,
  CatalystListItem,
  CatalystText,
  CatalystTextField,
} from "@/components/design-system";
import { fetchBoothItem, isShopAuthorId, parseBoothItemId } from "@/lib/booth-item";
import { clientAtom } from "@/models/atoms/credential";
import {
  ITEM_TYPE_LABELS,
  ITEM_TYPES,
  MAX_NAME_LENGTH,
  toPinAuthor,
  type EditablePin,
} from "@/models/epiclese-pin-editor";
import type {
  Catalyst,
  EpicleseAuthorResponse,
  EpicleseAuthorsResponse,
  EpiclesePlatformResponse,
} from "@natsuneko-laboratory/catalyst-sdk";
import { useAtomValue } from "jotai";
import { Check } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { withUniwind } from "uniwind";

import { MetadataRow } from "../metadata-row";
import { PickerHeader } from "../picker-header";
import type { AuthorFormValues } from "../world-picker/author-form-step";
import { FormField } from "../world-picker/form-field";
import { TEXT_INPUT_CLASS_NAME } from "../world-picker/world-form-step";

const UniCheck = withUniwind(Check);
const UniKeyboardAwareScrollView = withUniwind(KeyboardAwareScrollView);

// 名前と ID の部分一致なので、ありふれたサブドメインでは件数が多い。既定の 20 件より大きく取り、往復を減らす
const AUTHOR_PAGE_SIZE = 100;
const MAX_AUTHOR_PAGES = 5;

type Patch = Partial<Pick<EditablePin, "type" | "name" | "externalUrl" | "description" | "author">>;

type Props = {
  pin: EditablePin;
  platform: EpiclesePlatformResponse | undefined;
  onChange: (patch: Patch) => void;
  onPickAuthor: () => void;
  // BOOTH から取り込んだショップが、まだ作者として登録されていないとき。値を入れた作者の登録画面を開く
  onRegisterAuthor: (values: AuthorFormValues) => void;
  onBackToSearch: () => void;
  onDelete: () => void;
  onBack: () => void;
};

// 新しいアイテムは保存時にサーバーが作る。ここでは入力をピンに書き込むだけ
export const ItemCreateStep = ({
  pin,
  platform,
  onChange,
  onPickAuthor,
  onRegisterAuthor,
  onBackToSearch,
  onDelete,
  onBack,
}: Props) => {
  const client = useAtomValue(clientAtom);
  const insets = useSafeAreaInsets();
  const [isImporting, setIsImporting] = useState(false);
  // 再描画でボタンが無効になる前の二度押しで、取り込みが 2 本走らないようにする
  const importingRef = useRef(false);
  const boothItemId = parseBoothItemId(pin.externalUrl ?? "");
  // 取り込みの途中で画面を離れたら、届いた結果でピンを書き換えない
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // BOOTH から分かった項目だけを埋める。分からない項目 (説明や、推し量れない種類) は今の入力のまま残す
  const importFromBooth = async () => {
    if (!boothItemId || importingRef.current) return;

    importingRef.current = true;
    setIsImporting(true);
    try {
      const booth = await fetchBoothItem(boothItemId);
      if (!mountedRef.current) return;
      if (!booth) {
        Alert.alert("エラー", "BOOTH から商品の情報を取得できませんでした");
        return;
      }

      // 作者が見つからなければ null、検索に失敗したか探しきれずに分からなければ undefined。
      // 選んでいた作者は前のアイテムや別のショップのものでありうるので、ショップの作者が見つかれば替える。
      // 見つからないときは、わざと選んだ作者 (作者の VR-SNS のアカウントなど) でありうるので残す。
      // 検索に失敗したときに登録画面を開くと、同じショップの作者を二重に作りかねないので、作者は手入力に任せる
      const author = await findShopAuthor(client, booth.shop.subdomain).catch(() => undefined);
      if (!mountedRef.current) return;

      onChange({
        name: booth.name,
        externalUrl: booth.url,
        ...(booth.type ? { type: booth.type } : {}),
        ...(author ? { author: toPinAuthor(author) } : {}),
      });
      // 作者の登録画面はプラットフォームを選んでから開ける (作者の行と同じ)
      if (author === null && !pin.author && platform) {
        onRegisterAuthor({ platformId: null, name: booth.shop.name, platformIdentifier: booth.shop.url });
      }
    } finally {
      importingRef.current = false;
      if (mountedRef.current) setIsImporting(false);
    }
  };

  return (
    <>
      <PickerHeader title="アイテムを新規作成" left={{ label: "戻る", onPress: onBack }} />
      <UniKeyboardAwareScrollView
        bottomOffset={24}
        contentContainerClassName="gap-6 py-5"
        keyboardShouldPersistTaps="handled"
      >
        <Pressable onPress={onBackToSearch} className="self-start px-5">
          <CatalystText tone="tint">検索に戻る</CatalystText>
        </Pressable>

        <View className="px-5">
          <FormField label="販売ページ URL" description="BOOTH の URL なら、名前・作者・種類を取り込めます">
            <CatalystTextField
              value={pin.externalUrl ?? ""}
              onChangeText={(externalUrl) => onChange({ externalUrl })}
              // 取り込みの結果で URL と名前を書き換えるので、待つ間に入れた値が消えないよう触らせない
              editable={!isImporting}
              placeholder="https://booth.pm/ja/items/..."
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              className={TEXT_INPUT_CLASS_NAME}
            />
            <CatalystButton
              size="sm"
              tone="secondary"
              disabled={!boothItemId || isImporting}
              onPress={() => void importFromBooth()}
              className="self-start"
            >
              {isImporting && (
                <ActivityIndicator size="small" colorClassName="accent-light-tint dark:accent-dark-tint" />
              )}
              <CatalystButtonText>BOOTH から取り込む</CatalystButtonText>
            </CatalystButton>
          </FormField>
        </View>

        <View className="gap-2">
          <CatalystText variant="label" className="px-5">
            種類
          </CatalystText>
          <View>
            {ITEM_TYPES.map((type, i) => (
              <View key={type}>
                {i > 0 && <CatalystDivider className="ml-5 w-auto" />}
                <CatalystListItem
                  divided={false}
                  accessibilityRole="button"
                  accessibilityState={{ selected: pin.type === type }}
                  onPress={() => onChange({ type })}
                  className="min-h-12 px-5"
                >
                  <CatalystText className="flex-1 text-base">{ITEM_TYPE_LABELS[type]}</CatalystText>
                  {pin.type === type && <UniCheck size={20} className="text-light-tint dark:text-dark-tint" />}
                </CatalystListItem>
              </View>
            ))}
          </View>
        </View>

        <View className="gap-6 px-5">
          <FormField label="名前">
            <CatalystTextField
              value={pin.name}
              onChangeText={(name) => onChange({ name })}
              editable={!isImporting}
              placeholder="例：ネオンジャケット"
              maxLength={MAX_NAME_LENGTH}
              className={TEXT_INPUT_CLASS_NAME}
            />
          </FormField>
          <FormField label="作者" description={platform ? undefined : "先にプラットフォームを選択してください"}>
            <MetadataRow
              label="作者"
              value={pin.author?.name ?? "未選択"}
              disabled={!platform}
              onPress={onPickAuthor}
            />
          </FormField>
          <FormField label="説明">
            <CatalystTextField
              value={pin.description ?? ""}
              onChangeText={(description) => onChange({ description })}
              multiline
              maxLength={1024}
              className={TEXT_INPUT_CLASS_NAME}
            />
          </FormField>
          <Pressable onPress={onDelete} className="self-start py-2">
            <CatalystText tone="danger">ピンを削除</CatalystText>
          </Pressable>
        </View>
        {/* 末尾の入力欄がホームインジケーターに重ならないよう、下の安全領域ぶん余白を取る */}
        <View style={{ height: insets.bottom }} />
      </UniKeyboardAwareScrollView>
    </>
  );
};

// ショップの作者は、プラットフォーム無しで、ショップのサブドメインか URL を ID に持つ。
// 検索は名前と ID の部分一致なので、ID が一致するものを選ぶ。1 ページ目に無くても登録済みでありうるので、次のページも見る。
// offset は件数ではなくページの番号。ありふれたサブドメインで延々と引かないよう、MAX_AUTHOR_PAGES ページで諦める。
// 諦めたときは未登録とは言い切れないので、登録画面を開かないよう undefined (分からない) を返す
const findShopAuthor = async (
  client: Catalyst,
  subdomain: string,
): Promise<EpicleseAuthorResponse | null | undefined> => {
  // 1 ページ目は offset を付けない (ほかの一覧と同じ)
  let offset: number | undefined;
  for (let i = 0; i < MAX_AUTHOR_PAGES; i++) {
    const { data }: { data: EpicleseAuthorsResponse } = await client.epiclese.v1.authors.get({
      query: { q: subdomain, limit: AUTHOR_PAGE_SIZE, offset },
      throwOnError: true,
    });
    const found = data.items.find((author) => !author.platform && isShopAuthorId(author.platformIdentifier, subdomain));
    if (found) return found;
    if (data.page.next == null) return null;
    offset = data.page.next;
  }
  return undefined;
};
