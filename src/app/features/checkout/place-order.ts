import { Component } from '@angular/core';
import { Checkout } from './checkout';

/**
 * Standalone place-order page. The checkout form remains encapsulated in the
 * checkout feature while this component owns the page-level entry point.
 */
@Component({
  selector: 'app-place-order',
  imports: [Checkout],
  template: '<app-checkout />',
})
export class PlaceOrder {}
