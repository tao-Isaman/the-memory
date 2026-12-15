type EventName =
  | 'view_home'
  | 'click_usecase_tile'
  | 'view_usecase_page'
  | 'start_create'
  | 'complete_create'
  | 'view_preview'
  | 'start_checkout'
  | 'payment_success'
  | 'checkout_cancel'
  | 'share_link_click'
  | 'copy_link'
  | 'returning_user_session'
  | 'pwa_prompt_shown'
  | 'pwa_install_accepted'
  | 'pwa_install_dismissed'
  | 'pwa_installed'
  | 'pwa_launch_standalone'
  | 'view_memory'
  | 'complete_memory'
  | 'click_create_cta'
  | 'view_demo'
  | 'complete_demo'
  | 'replay_memory'
  | 'send_reaction'
  | 'view_universe_feed'
  | 'universe_reaction'
  | 'toggle_universe_share'
  | 'loy_cta_view'
  | 'loy_cta_click'
  | 'loy_template_start'
  | 'loy_popup_view'
  | 'loy_popup_click'
  | 'loy_popup_dismiss'
  // Gift mini-game (/gift) — Christmas / New-Year campaign funnel.
  | 'gift_start'
  | 'gift_unwrap_done'
  | 'gift_code_done'
  | 'gift_open_done'
  | 'gift_cta_click'
  | 'gift_card_saved'
  | 'gift_share_click';

interface EventParams {
  use_case?: string;
  theme?: string;
  memory_id?: string;
  source?: string;
  [key: string]: string | number | boolean | undefined;
}

declare global {
  interface Window {
    gtag: (...args: unknown[]) => void;
  }
}

export function trackEvent(event: EventName, params?: EventParams) {
  if (typeof window !== 'undefined' && window.gtag) {
    window.gtag('event', event, params);
  }
}
