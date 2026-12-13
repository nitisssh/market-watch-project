import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../../config/app.config';
import { Quote, SeedStock, Stock } from './quote';

type Row = [symbol: string, company: string, ltp: number, changePct: number, dayHigh: number, dayLow: number, volume: number, high52w: number, low52w: number];

const REFERENCE: Row[] = [
  ['RELIANCE', 'Reliance Industries', 1425.6, 2.35, 1430.0, 1398.2, 12_500_000, 1620.5, 1210.3],
  ['TCS', 'Tata Consultancy Services', 3467.8, 1.21, 3480.0, 3420.5, 8_700_000, 3950.0, 2890.1],
  ['HDFCBANK', 'HDFC Bank', 1892.25, -0.72, 1905.0, 1880.3, 10_100_000, 2000.0, 1580.2],
  ['INFY', 'Infosys', 1523.1, 0.88, 1530.0, 1505.2, 7_300_000, 1780.0, 1320.4],
  ['ICICIBANK', 'ICICI Bank', 1305.75, -0.15, 1314.2, 1298.0, 6_200_000, 1520.5, 1180.25],
  ['SBIN', 'State Bank of India', 812.4, 1.47, 816.6, 799.75, 9_800_000, 950.0, 680.2],
  ['BHARTIARTL', 'Bharti Airtel', 1732.2, -0.33, 1739.0, 1720.1, 5_500_000, 1980.0, 1420.3],
  ['ITC', 'ITC Limited', 412.15, 0.66, 414.0, 408.2, 4_100_000, 460.0, 380.25],
  ['KOTAKBANK', 'Kotak Mahindra Bank', 2028.7, -1.12, 2046.3, 2015.4, 3_900_000, 2380.0, 1720.1],
];

const EXTRA: Array<[string, string, number]> = [
  ['LT', 'Larsen & Toubro', 3620], ['HINDUNILVR', 'Hindustan Unilever', 2410], ['AXISBANK', 'Axis Bank', 1168],
  ['BAJFINANCE', 'Bajaj Finance', 7240], ['MARUTI', 'Maruti Suzuki India', 12650], ['ASIANPAINT', 'Asian Paints', 2890],
  ['SUNPHARMA', 'Sun Pharmaceutical', 1745], ['TITAN', 'Titan Company', 3480], ['WIPRO', 'Wipro', 542],
  ['HCLTECH', 'HCL Technologies', 1810], ['ULTRACEMCO', 'UltraTech Cement', 11320], ['NTPC', 'NTPC Limited', 362],
  ['ONGC', 'Oil & Natural Gas Corp', 258], ['POWERGRID', 'Power Grid Corporation', 318], ['TATAMOTORS', 'Tata Motors', 782],
  ['TATASTEEL', 'Tata Steel', 152], ['ADANIENT', 'Adani Enterprises', 2460], ['ADANIPORTS', 'Adani Ports & SEZ', 1385],
  ['JSWSTEEL', 'JSW Steel', 968], ['M&M', 'Mahindra & Mahindra', 3050], ['NESTLEIND', 'Nestle India', 2285],
  ['COALINDIA', 'Coal India', 412], ['BAJAJFINSV', 'Bajaj Finserv', 1890], ['TECHM', 'Tech Mahindra', 1655],
  ['DRREDDY', "Dr. Reddy's Laboratories", 1272], ['CIPLA', 'Cipla', 1510], ['GRASIM', 'Grasim Industries', 2640],
  ['HEROMOTOCO', 'Hero MotoCorp', 4820], ['EICHERMOT', 'Eicher Motors', 4975], ['BRITANNIA', 'Britannia Industries', 5120],
  ['DIVISLAB', "Divi's Laboratories", 5930], ['APOLLOHOSP', 'Apollo Hospitals', 6980], ['INDUSINDBK', 'IndusInd Bank', 1042],
  ['HINDALCO', 'Hindalco Industries', 668], ['BPCL', 'Bharat Petroleum', 304], ['TATACONSUM', 'Tata Consumer Products', 1012],
  ['SBILIFE', 'SBI Life Insurance', 1598], ['HDFCLIFE', 'HDFC Life Insurance', 702], ['BAJAJ-AUTO', 'Bajaj Auto', 9480],
  ['SHRIRAMFIN', 'Shriram Finance', 3105], ['TRENT', 'Trent', 6720],
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TICK_SIZE = 0.05;
export const roundToTick = (price: number): number => Math.round(Math.round(price / TICK_SIZE) * TICK_SIZE * 100) / 100;
export const round2 = (n: number): number => Math.round(n * 100) / 100;

function fromReference(row: Row): SeedStock {
  const [symbol, company, ltp, changePct, dayHigh, dayLow, volume, high52w, low52w] = row;
  return {
    symbol,
    company,
    prevClose: round2(ltp / (1 + changePct / 100)),
    quote: { symbol, ltp, changePct, dayHigh, dayLow, volume, high52w, low52w },
  };
}

function synthesize(symbol: string, company: string, base: number, rand: () => number): SeedStock {
  const prevClose = roundToTick(base);
  const changePct = round2((rand() - 0.5) * 4);
  const ltp = roundToTick(prevClose * (1 + changePct / 100));
  const quote: Quote = {
    symbol,
    ltp,
    changePct: round2(((ltp - prevClose) / prevClose) * 100),
    dayHigh: roundToTick(Math.max(ltp, prevClose) * (1 + rand() * 0.008)),
    dayLow: roundToTick(Math.min(ltp, prevClose) * (1 - rand() * 0.008)),
    volume: Math.round((1 + rand() * 11) * 1_000_000),
    high52w: roundToTick(ltp * (1.1 + rand() * 0.15)),
    low52w: roundToTick(ltp * (0.75 + rand() * 0.12)),
  };
  return { symbol, company, prevClose, quote };
}

@Injectable()
export class StockCatalog {
  private readonly seeds: SeedStock[] = [];
  private readonly bySymbol = new Map<string, Stock>();
  private readonly list: Stock[] = [];

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    const rand = mulberry32(20251112);
    for (let i = 0; i < config.stockCount; i++) {
      let seed: SeedStock;
      if (i < REFERENCE.length) {
        seed = fromReference(REFERENCE[i]);
      } else if (i < REFERENCE.length + EXTRA.length) {
        const [symbol, company, base] = EXTRA[i - REFERENCE.length];
        seed = synthesize(symbol, company, base, rand);
      } else {
        const n = String(i + 1).padStart(4, '0');
        seed = synthesize(`STK${n}`, `Simulated Company ${n}`, 50 + rand() * 4950, rand);
      }
      this.seeds.push(seed);
      const stock: Stock = { symbol: seed.symbol, company: seed.company };
      this.list.push(stock);
      this.bySymbol.set(stock.symbol, stock);
    }
  }

  all(): readonly Stock[] {
    return this.list;
  }

  seedData(): readonly SeedStock[] {
    return this.seeds;
  }

  has(symbol: string): boolean {
    return this.bySymbol.has(symbol);
  }

  get(symbol: string): Stock | undefined {
    return this.bySymbol.get(symbol);
  }

  search(term?: string): readonly Stock[] {
    const q = term?.trim().toLowerCase();
    if (!q) return this.list;
    return this.list.filter((s) => s.symbol.toLowerCase().includes(q) || s.company.toLowerCase().includes(q));
  }
}
