export type VersionType = "release" | "snapshot" | "old_beta" | "old_alpha";

export interface McVersion {
  id: string;
  type: VersionType;
  url: string;
  time: string;
  release_time: string;
  incomplete?: boolean;
  loader?: string;
  base_version?: string;
  loader_version?: string;
}

export interface VersionLatest {
  release: string;
  snapshot: string;
}

export interface VersionManifest {
  latest: VersionLatest;
  versions: McVersion[];
}

export interface Library {
  name: string;
  downloads: any;
  rules: any;
  natives: any;
}

export interface AssetIndex {
  id: string;
  sha1: string;
  size: number;
  total_size: number;
  url: string;
}

export interface Download {
  path?: string;
  url: string;
  size: number;
  sha1: string;
}

export interface VersionDownloads {
  client?: Download;
  server?: Download;
}

export interface VersionDetail {
  id: string;
  type: string;
  main_class: string;
  minecraft_arguments?: string;
  game_arguments?: any[];
  libraries: Library[];
  asset_index?: AssetIndex;
  assets?: string;
  downloads?: VersionDownloads;
  arguments?: any;
  /** Serialized by Rust as `inheritsFrom` when a loader version inherits. */
  inheritsFrom?: string;
  /** Serialized by Rust as `javaVersion` (camelCase) for the same reason. */
  javaVersion?: { component?: string; majorVersion?: number };
}

export type ProfileType = "microsoft" | "mojang" | "offline" | "ely";

export interface Profile {
  id: string;
  name: string;
  type: ProfileType;
  access_token?: string;
  username?: string;
  uuid?: string;
  version: string;
  last_played?: string;
  avatar?: string;
  default: boolean;
  refresh_token?: string | null;
  xuid?: string | null;
  client_id?: string | null;
  skin_url?: string | null;
  skin_variant?: string | null;
  cape_url?: string | null;
}

export interface LaunchRequest {
  profile_id: string;
  version_id: string;
  game_dir?: string;
  max_memory?: number;
  quick_play?: boolean;
  custom_resolution?: boolean;
  width?: number;
  height?: number;
  optimize_jvm?: boolean;
}

export interface LaunchResult {
  success: boolean;
  message: string;
  command?: string;
}

export interface LaunchProgress {
  stage: string;
  message: string;
  percent: number;
}

export interface GameStatus {
  version_id: string;
  pid: number;
}

export interface GameLogLine {
  id: number;
  time?: string;
  version_id: string;
  stream: "stdout" | "stderr" | string;
  line: string;
}

export interface InstallProgress {
  stage: string;
  message: string;
  current: number;
  total: number;
  percent: number;
}

export interface PatchNote {
  id: string;
  title: string;
  version: string;
  type: string;
  date: string;
  shortText: string;
  imageUrl: string;
  url: string;
}

export interface ModHit {
  source: string;
  id: string;
  name: string;
  description: string;
  icon_url?: string | null;
  downloads: number;
  author: string;
  categories: string[];
}

export interface ModEntry {
  file_name: string;
  name: string;
  size: number;
  enabled: boolean;
  project_id?: string | null;
  version_id?: string | null;
  version_number?: string | null;
  source?: string;
  title?: string | null;
  icon_url?: string | null;
  update_available?: boolean;
  description?: string | null;
  installed_as_dependency?: boolean;
}

export interface ModDependency {
  project_id: string;
  version_id?: string | null;
  dependency_type: string;
}

export interface ModInstallReport {
  files: string[];
  dependencies: string[];
  skipped: string[];
}

export interface ModVersionSummary {
  id: string;
  name: string;
  version_number: string;
  version_type: string;
  game_versions: string[];
  loaders: string[];
  downloads: number;
  date_published: string;
  file_name: string;
  file_size: number;
  required: ModDependency[];
}

export interface ModProjectDetail {
  id: string;
  slug: string;
  title: string;
  description: string;
  body: string;
  icon_url?: string | null;
  downloads: number;
  followers: number;
  author: string;
  categories: string[];
  loaders: string[];
  game_versions: string[];
  project_type: string;
  client_side: string;
  server_side: string;
  source_url: string;
  license: string;
  gallery: string[];
  page_url: string;
}

export type Tab =
  | "play"
  | "installations"
  | "mods"
  | "skins"
  | "patch-notes"
  | "settings"
  | "whats-new";
