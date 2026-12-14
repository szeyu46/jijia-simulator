import type {
  GameState,
  WeekPhase,
  IngredientType,
  ProcurementChannel,
  Position,
  SauceType,
  SauceLevel,
  PlatformId,
  PrivateDomainChannel,
  PrivateDomainStrategy,
  B2BMerchantType,
  FurnitureType,
} from '../types'
import type { Channel, Offer, Suite } from '../config/edition'
export type GameAction =
  | {
      type: 'CONFIGURE_TOOLS'
      payload: Partial<Pick<Suite, 'template' | 'buffer' | 'autoBuy' | 'autoAppeal' | 'limit' | 'manager'>>
    }
  | { type: 'RESCUE'; payload: 'community' | 'platforms' | 'aid' | 'monitor' | 'normal' }
  | { type: 'SET_OFFER'; channel: Channel; offer: Offer }
  | { type: 'BEGIN_EXPERIMENT'; channel: Channel; a: Offer; b: Offer; duration: 1 | 2 | 4 }
  | { type: 'END_EXPERIMENT' }
  | { type: 'CONTINUE_GAME' }
  | { type: 'RUN_MONTH' }
  | { type: 'SET_WEEK_PHASE'; payload: WeekPhase }
  | { type: 'ADVANCE_WEEK' }
  | {
      type: 'PURCHASE_INGREDIENTS'
      payload: {
        ingredientType: IngredientType
        quantity: number
        channel: ProcurementChannel
        unitPrice: number
      }
    }
  | {
      type: 'BATCH_PURCHASE_INGREDIENTS'
      payload: {
        items: {
          ingredientType: IngredientType
          quantity: number
          channel: ProcurementChannel
          unitPrice: number
        }[]
      }
    }
  | { type: 'RECRUIT_EMPLOYEES' }
  | { type: 'HIRE_EMPLOYEE'; payload: { candidateId: string; bargain: boolean } }
  | { type: 'FIRE_EMPLOYEE'; payload: { employeeId: string } }
  | { type: 'ASSIGN_POSITION'; payload: { employeeId: string; position: Position } }
  | { type: 'TOGGLE_DUAL_ROLE'; payload: { employeeId: string } }
  | { type: 'RESEARCH_RECIPE'; payload: Record<SauceType, SauceLevel> }
  | { type: 'PATENT_RECIPE'; payload: { recipeId: string } }
  | { type: 'SET_ACTIVE_RECIPE'; payload: { recipeId: string } }
  | { type: 'JOIN_PLATFORM'; payload: { platformId: PlatformId } }
  | { type: 'LEAVE_PLATFORM'; payload: { platformId: PlatformId } }
  | { type: 'TOGGLE_PLATFORM_DELEGATION'; payload: { platformId: PlatformId } }
  | {
      type: 'SET_DELIVERY_METHOD'
      payload: { platformId: PlatformId; method: 'platform_rider' | 'self_delivery' }
    }
  | { type: 'TOGGLE_PLATFORM_MARKETING'; payload: { platformId: PlatformId } }
  | { type: 'ACTIVATE_PRIVATE_DOMAIN'; payload: { channel: PrivateDomainChannel } }
  | { type: 'DELEGATE_PRIVATE_DOMAIN'; payload: { channel: PrivateDomainChannel; employeeId: string | null } }
  | { type: 'EXPAND_B2B' }
  | { type: 'SIGN_B2B_CONTRACT'; payload: { merchantType: B2BMerchantType; negotiate?: boolean } }
  | { type: 'BUY_FURNITURE'; payload: { furnitureType: FurnitureType } }
  | { type: 'EXPAND_SHOP' }
  | { type: 'BUILD_FLOOR2' }
  | { type: 'GET_BEER_LICENSE' }
  | { type: 'PLAN_MARKETING' }
  | { type: 'APPEAL_REVIEW'; payload: { reviewIndex: number } }
  | { type: 'APPEAL_ALL_REVIEWS' }
  | { type: 'COMMUNICATE_HQ' }
  | { type: 'DISCARD_EXPIRED'; payload: { inventoryIndex: number } }
  | { type: 'USE_EXPIRED'; payload: { inventoryIndex: number } }
  | { type: 'DISMISS_NOTIFICATION'; payload: { index: number } }
  | {
      type: 'START_GAME'
      lean?: boolean
      seed?: number
      difficulty?: GameState['difficulty']
      goal?: GameState['goal']
    }
  | { type: 'ACQUIRE_BRAND' }
  | { type: 'SET_BRAND_SHARE'; payload: number }
  | { type: 'OPEN_BRANCH'; finance?: boolean }
  | { type: 'SET_PRICE'; payload: number }
  | { type: 'SET_PRIORITY'; payload: { strategy: GameState['priority']; channels?: string[] } }
  | { type: 'SET_MARKETING_TIER'; payload: { platformId: PlatformId; tier?: 300 | 800 | 1500 } }
  | { type: 'MESSAGE'; payload: string }
  | { type: 'LOAD_STATE'; payload: GameState }
  | { type: 'PLATFORM_OPERATION'; payload: { platformId: PlatformId } }
  | { type: 'PRIVATE_DOMAIN_OPERATION'; payload: { channel: PrivateDomainChannel } }
  | { type: 'COMPLETE_TUTORIAL_STEP'; payload: { week: number } }
  | { type: 'DECLARE_INDEPENDENCE' }
  | { type: 'DISMISS_BANKRUPTCY_STORY' }
  | { type: 'TALK_TO_EMPLOYEE'; payload: { employeeId: string } }
  | { type: 'PUSH_EMPLOYEE'; payload: { employeeId: string } }
  | { type: 'DISMISS_TUTORIAL' }
  | { type: 'SAVE_GAME'; payload: { slot: number } }
  | { type: 'SET_SHOP_NAME'; payload: { name: string } }
  | { type: 'LOAD_SAVE'; payload: { slot: number } }
  | { type: 'DISMISS_TALENT_SUBSIDY' }
  | { type: 'REPAY_LOAN'; payload: { loanIndex: number } }
  | { type: 'TOGGLE_SKU_FRANCHISE'; payload: { skuId: string } }
  | { type: 'TOGGLE_SKU_INDEPENDENT'; payload: { skuId: string } }
  | {
      type: 'SET_PRIVATE_DOMAIN_STRATEGY'
      payload: { channel: PrivateDomainChannel; strategy: PrivateDomainStrategy }
    }
  | { type: 'REPAIR_FURNITURE'; payload: { furnitureType: FurnitureType } }
  | { type: 'STOP_MARKETING'; payload: { eventType: string } }
  | { type: 'HIRE_INTERN' }
  | { type: 'OUTSOURCE_CHANNEL'; payload: { channel: string; outsourceType: 'emergency' | 'longterm' } }
  | { type: 'STOP_OUTSOURCE'; payload: { channel: string } }
  | { type: 'TOGGLE_WATCH_PARTY'; payload: { eventType: string } }
  | { type: 'CYCLE_TITLE' }
  | { type: 'LEAVE_FRANCHISE' }
