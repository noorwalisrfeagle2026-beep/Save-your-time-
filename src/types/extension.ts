export type WorkspaceTab = 'package' | 'publish' | 'automation' | 'releases';

export interface ExtensionFile {
  path: string;
  content: string | Uint8Array;
  isBinary: boolean;
  size: number;
  mimeType: string;
}

export interface ManifestV3 {
  manifest_version: number;
  name: string;
  version: string;
  description?: string;
  icons?: Record<string, string>;
  action?: {
    default_popup?: string;
    default_title?: string;
    default_icon?: Record<string, string> | string;
  };
  side_panel?: {
    default_path: string;
  };
  chrome_url_overrides?: {
    newtab?: string;
  };
  background?: {
    service_worker?: string;
    type?: 'module';
    scripts?: string[];
    persistent?: boolean;
  };
  permissions?: string[];
  host_permissions?: string[];
  content_scripts?: Array<{
    matches: string[];
    js?: string[];
    css?: string[];
  }>;
  browser_action?: Record<string, unknown>;
  page_action?: Record<string, unknown>;
  [key: string]: unknown;
}

export type ValidationSeverity = 'pass' | 'warning' | 'error';

export interface ValidationCheck {
  id: string;
  label: string;
  severity: ValidationSeverity;
  detail: string;
  autoFixable?: boolean;
}

export interface WebAppWrapperConfig {
  name: string;
  version: string;
  description: string;
  targetUrl: string;
  displayMode: 'popup' | 'sidepanel' | 'newtab';
  accentColor: string;
  includeTabPermission: boolean;
}

export interface CwsCredentials {
  authMode: 'oauth2' | 'token';
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  accessToken: string;
  itemId: string;
  publishTarget: 'default' | 'trustedTesters';
  deployPercentage: number;
  autoPublish: boolean;
}

export interface ReleaseRecord {
  id: string;
  timestamp: string;
  name: string;
  version: string;
  itemId: string;
  action: 'packaged' | 'uploaded' | 'published' | 'failed';
  zipSizeBytes: number;
  summary: string;
  responseJson?: string;
}

export interface PipelineStep {
  id: string;
  label: string;
  status: 'idle' | 'running' | 'success' | 'error';
  detail?: string;
}
