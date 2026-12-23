import { NativeModule, requireOptionalNativeModule } from 'expo';

export type NearbyProject = {
  url: string;
  name?: string;
  sdk?: string;
  laptop?: string;
};

declare class AppBeamNearby extends NativeModule<{
  onChange: (event: { projects: NearbyProject[] }) => void;
}> {
  start(): void;
  stop(): void;
}

/** Null when the screens run somewhere without the native part, such as a browser. */
export default requireOptionalNativeModule<AppBeamNearby>('AppBeamNearby');
