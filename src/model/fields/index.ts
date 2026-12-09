import type { RelationConstructor } from "../types";
import XQLArray from "./XQLArray";
import XQLBinary from "./XQLBinary";
import XQLBoolean from "./XQLBoolean";
import XQLDate from "./XQLDate";
import XQLEnum from "./XQLEnum";
import XQLField from "./XQLField";
import XQLFile from "./XQLFile";
import XQLID from "./XQLID";
import XQLJson from "./XQLJson";
import XQLMany from "./XQLMany";
import XQLNumber from "./XQLNumber";
import XQLObject from "./XQLObject";
import type { XQLObjectShape } from "./XQLObject";
import XQLOne from "./XQLOne";
import XQLRecord from "./XQLRecord";
import XQLString from "./XQLString";
import XQLTuple from "./XQLTuple";
import XQLUnion from "./XQLUnion";
import XQLEmail from "./additional/XQLEmail";
import XQLIP from "./additional/XQLIP";
import XQLName from "./additional/XQLName";
import XQLPassword from "./additional/XQLPassword";
import XQLPhone from "./additional/XQLPhone";
import XQLPhoto from "./additional/XQLPhoto";
import XQLSlug from "./additional/XQLSlug";
import XQLUrl from "./additional/XQLUrl";
import XQLUsername from "./additional/XQLUsername";
import XQLUuid from "./additional/XQLUuid";

class XQL {
  static id() {
    return new XQLID();
  }

  static string(length?: number) {
    return new XQLString(length);
  }

  static number() {
    return new XQLNumber();
  }

  static boolean() {
    return new XQLBoolean();
  }

  static date() {
    return new XQLDate();
  }

  static enum<const T extends readonly string[]>(values: T) {
    return new XQLEnum(values);
  }

  static json<T = Record<string, unknown>>() {
    return new XQLJson<T>();
  }

  static binary() {
    return new XQLBinary();
  }

  static file(maxSizeBytes?: number) {
    return new XQLFile(maxSizeBytes);
  }

  static object<const T extends XQLObjectShape>(shape: T) {
    return new XQLObject(shape);
  }

  static record<V extends XQLField<any>>(value: V): XQLRecord<V>;
  static record<K extends XQLField<PropertyKey>, V extends XQLField<any>>(
    key: K,
    value: V,
  ): XQLRecord<V, K>;
  static record(keyOrValue: XQLField<any>, value?: XQLField<any>) {
    return value
      ? new XQLRecord(keyOrValue, value)
      : new XQLRecord(keyOrValue);
  }

  static union<const T extends readonly XQLField<any>[]>(types: T) {
    return new XQLUnion(types);
  }

  static tuple<const T extends readonly XQLField<any>[]>(items: T) {
    return new XQLTuple(items);
  }

  static array<T extends XQLField<any>>(item: T) {
    return new XQLArray(item);
  }

  static one<M = any>(schema: RelationConstructor<M>) {
    return new XQLOne<M>(schema);
  }

  static many<M = any, const K extends string = string>(
    schema: RelationConstructor<M>,
    column: K,
  ) {
    return new XQLMany<M, K>(schema, column);
  }

  // Universal presets
  static uuid() {
    return new XQLUuid();
  }

  static email() {
    return new XQLEmail();
  }

  static url() {
    return new XQLUrl();
  }

  static slug() {
    return new XQLSlug();
  }

  static createdAt() {
    return new XQLDate().now();
  }

  static updatedAt() {
    return new XQLDate().now().onUpdate();
  }

  // Common app presets
  static name() {
    return new XQLName();
  }

  static username() {
    return new XQLUsername();
  }

  static password(strong = false) {
    return new XQLPassword(strong);
  }

  static phone() {
    return new XQLPhone();
  }

  static ip() {
    return new XQLIP();
  }

  static photo(maxSizeBytes?: number) {
    return new XQLPhoto(maxSizeBytes);
  }

  static title() {
    return new XQLString().min(1).max(200);
  }

  static description() {
    return new XQLString().max(1000);
  }

  static token(length = 64) {
    return new XQLString().length(length).unique().index();
  }

  static amount() {
    return new XQLNumber().decimal(12, 2).positive();
  }

  static gender() {
    return new XQLEnum(["male", "female", "other"] as const).index();
  }

  static status<const T extends readonly string[]>(values: T) {
    return new XQLEnum(values).index();
  }

  static role<const T extends readonly string[]>(values: T) {
    return new XQLEnum(values).index();
  }

  static metadata() {
    return new XQLRecord(
      new XQLString(),
      new XQLUnion([
        new XQLString(),
        new XQLNumber(),
        new XQLBoolean(),
        new XQLDate(),
      ]),
    );
  }

  static key() {
    return new XQLString().max(100).index();
  }

  static value() {
    return new XQLString().max(1000);
  }
}

export {
  XQLArray,
  XQLBinary,
  XQLBoolean,
  XQLDate,
  XQLEmail,
  XQLEnum,
  XQLField,
  XQLFile,
  XQLID,
  XQLIP,
  XQLJson,
  XQLMany,
  XQLName,
  XQLNumber,
  XQLObject,
  XQLOne,
  XQLPassword,
  XQLPhone,
  XQLPhoto,
  XQLRecord,
  XQLSlug,
  XQLString,
  XQLTuple,
  XQLUnion,
  XQLUrl,
  XQLUsername,
  XQLUuid,
};
export type { NullableField, XQLFieldKind, XQLFieldMeta } from "./XQLField";
export type { ReferentialAction } from "./XQLOne";
export type { InferObjectShape, XQLObjectShape } from "./XQLObject";
export type { InferTupleItems } from "./XQLTuple";
export default XQL;
