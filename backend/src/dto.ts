import { IsEmail, IsEnum, IsOptional, IsString, Length, MaxLength, IsBoolean } from 'class-validator';
import { Role, Quality, ReviewStatus, AlertStatus } from '@prisma/client';
export class LoginDto { @IsEmail() email!:string; @IsString() @Length(1,200) password!:string; }
export class TokenDto { @IsString() @Length(32,200) refreshToken!:string; }
export class UserDto { @IsString() @Length(1,100) name!:string; @IsEmail() email!:string; @IsString() @Length(12,200) password!:string; @IsEnum(Role) role!:Role; }
export class BatchDto { @IsString() @Length(1,200) supplierName!:string; @IsOptional() @IsString() fruitTypeId?:string; }
export class FruitDto { @IsString() @Length(1,100) name!:string; @IsString() @Length(1,50) code!:string; @IsOptional() @IsString() @MaxLength(500) description?:string; }
export class CameraDto { @IsString() @Length(1,100) name!:string; @IsOptional() @IsString() @MaxLength(200) location?:string; }
export class ReviewDto { @IsEnum(ReviewStatus) reviewStatus!:ReviewStatus; @IsOptional() @IsEnum(Quality) correctedQuality?:Quality; @IsOptional() @IsString() @MaxLength(50) correctedFruitType?:string; @IsOptional() @IsString() @MaxLength(1000) reviewNotes?:string; @IsOptional() @IsBoolean() flagged?:boolean; }
export class AlertDto { @IsEnum(AlertStatus) status!:AlertStatus; }
