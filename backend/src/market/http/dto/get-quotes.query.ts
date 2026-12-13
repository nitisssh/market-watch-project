import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString, MaxLength } from 'class-validator';

export class GetQuotesQueryDto {
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
      : value,
  )
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  symbols!: string[];
}
