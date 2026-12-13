import { Controller, Get, Query } from '@nestjs/common';
import { Quote } from '../domain/quote';
import { QuoteCacheService } from '../quotes/quote-cache.service';
import { GetQuotesQueryDto } from './dto/get-quotes.query';

@Controller({ path: 'quotes', version: '1' })
export class QuotesController {
  constructor(private readonly cache: QuoteCacheService) {}

  @Get()
  snapshot(@Query() query: GetQuotesQueryDto): { data: Quote[]; meta: { ts: number } } {
    return { data: this.cache.getMany(query.symbols), meta: { ts: Date.now() } };
  }
}
