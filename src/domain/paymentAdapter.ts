import type { PaymentMethod } from '../types/domain';

export interface GatewayCheckoutRequest {
  referenceCode: string;
  amountCents: number;
  method: Extract<PaymentMethod, 'BIZUM_ECOMMERCE' | 'CARD' | 'APPLE_PAY' | 'GOOGLE_PAY'>;
  payerPhone?: string;
  cardLast4?: string;
  description: string;
}

export interface GatewayCheckoutResult {
  success: boolean;
  provider: 'SIMULATED' | 'STRIPE' | 'REDSYS';
  transactionId: string;
  paidAt: string;
}

export interface PaymentGatewayAdapter {
  providerName: 'SIMULATED' | 'STRIPE' | 'REDSYS';
  processPayment(req: GatewayCheckoutRequest): Promise<GatewayCheckoutResult>;
}

/**
 * Simulated gateway adapter providing an instant, realistic checkout flow
 * (Bizum E-Commerce / Card / Apple Pay / Google Pay).
 * Ready to swap for live Stripe or Redsys Checkout via backend endpoint.
 */
export const paymentGatewayAdapter: PaymentGatewayAdapter = {
  providerName: 'SIMULATED',
  async processPayment(req: GatewayCheckoutRequest): Promise<GatewayCheckoutResult> {
    await new Promise((resolve) => setTimeout(resolve, 950));
    const txPrefix = req.method === 'BIZUM_ECOMMERCE' ? 'BZM' : req.method === 'CARD' ? 'CRD' : 'WLT';
    const randomCode = Math.random().toString(36).substring(2, 10).toUpperCase();
    return {
      success: true,
      provider: 'SIMULATED',
      transactionId: `${txPrefix}_${randomCode}`,
      paidAt: new Date().toISOString(),
    };
  },
};
