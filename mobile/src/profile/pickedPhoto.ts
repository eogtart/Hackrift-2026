import { photoDataUri, type PickedAsset } from "./profileEditLogic";

/** A gallery pick as a base64 data URI for the profile. (Native: the picker already compressed it.) */
export async function pickedPhotoToDataUri(asset: PickedAsset): Promise<string | null> {
  return photoDataUri(asset);
}
