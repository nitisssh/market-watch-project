import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { paginate, Paginated } from '../../common/dto/pagination.dto';
import { Quote, Stock } from '../domain/quote';
import { StockCatalog } from '../domain/stock-catalog';
import { QuoteCacheService } from '../quotes/quote-cache.service';
import { ListStocksQueryDto } from './dto/list-stocks.query';

@Controller({ path: 'stocks', version: '1' })
export class StocksController {
  constructor(
    private readonly catalog: StockCatalog,
    private readonly cache: QuoteCacheService,
  ) {}

  @Get()
  list(@Query() query: ListStocksQueryDto): Paginated<Stock> {
    return paginate([...this.catalog.search(query.search)], query.page, query.limit);
  }

  @Get(':symbol')
  get(@Param('symbol') symbol: string): { data: Stock & { quote: Quote | null } } {
    const stock = this.catalog.get(symbol.toUpperCase());
    if (!stock) throw new NotFoundException(`Unknown symbol "${symbol}"`);
    return { data: { ...stock, quote: this.cache.get(stock.symbol) ?? null } };
  }
}
