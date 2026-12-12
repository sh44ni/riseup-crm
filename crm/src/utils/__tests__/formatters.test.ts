import { describe, it, expect } from 'vitest';
import { formatStreetAddress, formatPersonName, formatCityName, formatStateCode } from '../formatters';

describe('formatters', () => {
  describe('formatStreetAddress', () => {
    it('preserves directional street names while abbreviating the trailing street suffix', () => {
      expect(formatStreetAddress('123 West Street')).toBe('123 West St');
    });

    it('preserves suffix-like words in the street name and only abbreviates the suffix position', () => {
      expect(formatStreetAddress('900 Court Street')).toBe('900 Court St');
      expect(formatStreetAddress('800 Valley View Drive')).toBe('800 Valley View Dr');
    });

    it('formats unit designators and capitalizes unit letters', () => {
      expect(formatStreetAddress('450 Park Avenue Apt 4b')).toBe('450 Park Ave Apt 4B');
    });

    it('deduplicates trailing state segments', () => {
      expect(formatStreetAddress('Oceanside, CA, CA')).toBe('Oceanside, CA');
    });
  });

  describe('formatPersonName', () => {
    it('normalizes spacing, casing, and Mc/O’ prefixes', () => {
      expect(formatPersonName('  john   mcdonald  ')).toBe('John McDonald');
      expect(formatPersonName("sarah o'connor")).toBe("Sarah O'Connor");
    });

    it('uppercases alphanumeric tokens and business acronyms', () => {
      expect(formatPersonName('e2e lead 1791')).toBe('E2E Lead 1791');
      expect(formatPersonName('sunset hoa llc')).toBe('Sunset HOA LLC');
    });
  });

  describe('formatCityName', () => {
    it('standardizes city name capitalization, spacing, and strips trailing state codes', () => {
      expect(formatCityName('  san   diego ')).toBe('San Diego');
      expect(formatCityName('LA JOLLA')).toBe('La Jolla');
      expect(formatCityName('Oceanside, CA')).toBe('Oceanside');
      expect(formatCityName('Oceanside, CA, CA')).toBe('Oceanside');
    });
  });

  describe('formatStateCode', () => {
    it('maps state names and 2-letter codes to uppercase USPS abbreviations', () => {
      expect(formatStateCode('california')).toBe('CA');
      expect(formatStateCode('ca')).toBe('CA');
      expect(formatStateCode('New York')).toBe('NY');
    });
  });
});
