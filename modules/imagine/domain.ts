export type SlotImage = { kind: "device"; file: File } | { kind: "profile"; url: string };
export type SlotImages = Readonly<Record<string, SlotImage>>;

export type ImagePick = {
  index: number;
  slot: string;
  images: SlotImages;
};
