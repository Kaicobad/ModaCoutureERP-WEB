import { Injectable, inject } from '@angular/core';
import { AuthService } from './auth.service';

export type SamplingFieldType = 'text' | 'number' | 'date' | 'boolean' | 'long-text' | 'select';

export interface SamplingOption {
  value: string;
  label: string;
}

export interface SamplingField {
  key: string;
  label: string;
  type: SamplingFieldType;
  required?: boolean;
  optionsResource?: string;
  options?: SamplingOption[];
}

export interface SamplingResource {
  label: string;
  path: string;
  fields: SamplingField[];
}

export type SamplingRecord = Record<string, unknown>;

export const SAMPLING_RESOURCES: SamplingResource[] = [
  {
    label: 'Buyers',
    path: 'buyers',
    fields: [
      { key: 'code', label: 'Code', type: 'text', required: true },
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'countryId', label: 'Country', type: 'number', optionsResource: 'Countries' },
      { key: 'address', label: 'Address', type: 'text' },
      { key: 'notes', label: 'Notes', type: 'long-text' },
      { key: 'isActive', label: 'Active', type: 'boolean', required: true }
    ]
  },
  {
    label: 'Countries',
    path: 'Countries',
    fields: [
      { key: 'iso2', label: 'ISO 2', type: 'text', required: true },
      { key: 'iso3', label: 'ISO 3', type: 'text', required: true },
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'phoneCode', label: 'Phone code', type: 'text' },
      { key: 'isActive', label: 'Active', type: 'boolean', required: true }
    ]
  },
  {
    label: 'Buyer contacts',
    path: 'BuyerContacts',
    fields: [
      { key: 'buyerId', label: 'Buyer', type: 'number', required: true, optionsResource: 'buyers' },
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'designation', label: 'Designation', type: 'text' },
      { key: 'email', label: 'Email', type: 'text' },
      { key: 'phone', label: 'Phone', type: 'text' }
    ]
  },
  {
    label: 'Seasons',
    path: 'Seasons',
    fields: [
      { key: 'code', label: 'Code', type: 'text', required: true },
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'startDate', label: 'Start date', type: 'date' },
      { key: 'endDate', label: 'End date', type: 'date' }
    ]
  },
  {
    label: 'Machine types',
    path: 'MachineTypes',
    fields: [
      { key: 'code', label: 'Code', type: 'text', required: true },
      { key: 'name', label: 'Name', type: 'text', required: true }
    ]
  },
  {
    label: 'Machine gauges',
    path: 'MachineGauges',
    fields: [
      { key: 'machineTypeId', label: 'Machine type', type: 'number', optionsResource: 'MachineTypes' },
      { key: 'gaugeGg', label: 'Gauge (GG)', type: 'number', required: true }
    ]
  },
  {
    label: 'Garment types',
    path: 'GarmentTypes',
    fields: [{ key: 'name', label: 'Name', type: 'text', required: true }]
  },
  {
    label: 'Colors',
    path: 'Colors',
    fields: [
      { key: 'buyerId', label: 'Buyer', type: 'number', optionsResource: 'buyers' },
      { key: 'code', label: 'Code', type: 'text', required: true },
      { key: 'name', label: 'Name', type: 'text', required: true }
    ]
  },
  {
    label: 'Currencies',
    path: 'Currencies',
    fields: [
      { key: 'code', label: 'Code', type: 'text', required: true },
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'symbol', label: 'Symbol', type: 'text' }
    ]
  },
  {
    label: 'Price terms',
    path: 'PriceTerms',
    fields: [
      { key: 'code', label: 'Code', type: 'text', required: true },
      { key: 'name', label: 'Name', type: 'text', required: true }
    ]
  },
  {
    label: 'Compositions',
    path: 'Compositions',
    fields: [{ key: 'name', label: 'Name', type: 'text', required: true }]
  },
  {
    label: 'Yarn counts',
    path: 'YarnCounts',
    fields: [{ key: 'name', label: 'Name', type: 'text', required: true }]
  },
  {
    label: 'Stages',
    path: 'Stages',
    fields: [
      { key: 'seq', label: 'Sequence', type: 'number', required: true },
      { key: 'code', label: 'Code', type: 'text', required: true },
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'isTerminal', label: 'Terminal', type: 'boolean', required: true }
    ]
  },
  {
    label: 'Cost components',
    path: 'CostComponents',
    fields: [
      { key: 'code', label: 'Code', type: 'text', required: true },
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'sortOrder', label: 'Sort order', type: 'number' }
    ]
  },
  {
    label: 'Yarn suppliers',
    path: 'YarnSuppliers',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'countryId', label: 'Country', type: 'number', optionsResource: 'Countries' },
      { key: 'contact', label: 'Contact', type: 'text' },
      { key: 'isActive', label: 'Active', type: 'boolean', required: true }
    ]
  },
  {
    label: 'Yarns',
    path: 'Yarns',
    fields: [
      { key: 'supplierId', label: 'Supplier', type: 'number', optionsResource: 'YarnSuppliers' },
      { key: 'compositionId', label: 'Composition', type: 'number', required: true, optionsResource: 'Compositions' },
      { key: 'yarnCountId', label: 'Yarn count', type: 'number', optionsResource: 'YarnCounts' },
      { key: 'pricePerLb', label: 'Price per lb', type: 'number' },
      { key: 'currencyId', label: 'Currency', type: 'number', required: true, optionsResource: 'Currencies' },
      { key: 'priceDate', label: 'Price date', type: 'date' }
    ]
  },
  {
    label: 'Styles',
    path: 'Styles',
    fields: [
      { key: 'buyerId', label: 'Buyer', type: 'number', required: true, optionsResource: 'buyers' },
      { key: 'seasonId', label: 'Season', type: 'number', optionsResource: 'Seasons' },
      { key: 'styleNo', label: 'Style number', type: 'text', required: true },
      { key: 'gistSl', label: 'Gist SL', type: 'number' },
      { key: 'description', label: 'Description', type: 'text' },
      {
        key: 'genderGroup', label: 'Gender group', type: 'select',
        options: ['MENS', 'BOYS', 'WOMENS', 'GIRLS', 'UNISEX'].map(value => ({ value, label: value }))
      },
      { key: 'garmentTypeId', label: 'Garment type', type: 'number', optionsResource: 'GarmentTypes' },
      { key: 'machineGaugeId', label: 'Machine gauge', type: 'number', optionsResource: 'MachineGauges' },
      { key: 'knitTimeMin', label: 'Knit time (min)', type: 'number' },
      { key: 'weightG', label: 'Weight (g)', type: 'number' },
      {
        key: 'origin', label: 'Origin', type: 'select', required: true,
        options: [
          { value: 'BUYER_SAMPLE', label: 'Buyer sample' },
          { value: 'PRESENTATION', label: 'Presentation' }
        ]
      },
      { key: 'picturePath', label: 'Picture path', type: 'text' },
      { key: 'remarks', label: 'Remarks', type: 'long-text' }
    ]
  }
];

@Injectable({ providedIn: 'root' })
export class SamplingService {
  private readonly auth = inject(AuthService);

  async getMasterRecords(resource: SamplingResource): Promise<SamplingRecord[]> {
    return this.getPagedArray(resource.path);
  }

  async getMasterRecordsByPath(path: string): Promise<SamplingRecord[]> {
    const resource = SAMPLING_RESOURCES.find(item => item.path === path);
    if (!resource) throw new Error(`Unknown Sampling master-data resource: ${path}`);
    return this.getMasterRecords(resource);
  }

  createMasterRecord(resource: SamplingResource, body: object): Promise<SamplingRecord> {
    return this.auth.authorized('POST', `/${resource.path}`, body, 'sampling');
  }

  updateMasterRecord(resource: SamplingResource, id: number, body: object): Promise<SamplingRecord> {
    return this.auth.authorized('PUT', `/${resource.path}/${id}`, body, 'sampling');
  }

  deleteMasterRecord(resource: SamplingResource, id: number): Promise<void> {
    return this.auth.authorized('DELETE', `/${resource.path}/${id}`, undefined, 'sampling');
  }

  async getSamples(): Promise<SamplingRecord[]> {
    return this.getPagedArray('samples');
  }

  createSample(body: object): Promise<SamplingRecord> {
    return this.auth.authorized('POST', '/samples', body, 'sampling');
  }

  updateSample(id: number, body: object): Promise<SamplingRecord> {
    return this.auth.authorized('PUT', `/samples/${id}`, body, 'sampling');
  }

  archiveSample(id: number): Promise<SamplingRecord> {
    return this.auth.authorized('PUT', `/samples/${id}/archive`, {}, 'sampling');
  }

  changeSampleStage(id: number, stageId: number): Promise<SamplingRecord> {
    return this.auth.authorized('PUT', `/samples/${id}/stage`, { stageId }, 'sampling');
  }

  async getSampleHistory(id: number): Promise<SamplingRecord[]> {
    return this.getArray(`/samples/${id}/history`);
  }

  async getSampleDecisions(id: number): Promise<SamplingRecord[]> {
    return this.getArray(`/samples/${id}/decisions`);
  }

  createSampleDecision(id: number, body: object): Promise<SamplingRecord> {
    return this.auth.authorized('POST', `/samples/${id}/decisions`, body, 'sampling');
  }

  getSampleImages(id: number): Promise<SamplingRecord[]> {
    return this.getArray(`/samples/${id}/images`);
  }

  getSampleImage(sampleId: number, imageId: number): Promise<Blob> {
    return this.auth.authorizedBlob(`/samples/${sampleId}/images/${imageId}`, 'sampling');
  }

  uploadSampleImage(sampleId: number, file: File): Promise<SamplingRecord> {
    const body = new FormData();
    body.append('file', file);
    return this.auth.authorized('POST', `/samples/${sampleId}/images`, body, 'sampling');
  }

  deleteSampleImage(sampleId: number, imageId: number): Promise<void> {
    return this.auth.authorized('DELETE', `/samples/${sampleId}/images/${imageId}`, undefined, 'sampling');
  }

  async getBulkOrders(): Promise<SamplingRecord[]> {
    return this.getPagedArray('bulkorders');
  }

  createBulkOrder(body: object): Promise<SamplingRecord> {
    return this.auth.authorized('POST', '/bulkorders', body, 'sampling');
  }

  updateBulkOrder(id: number, body: object): Promise<SamplingRecord> {
    return this.auth.authorized('PUT', `/bulkorders/${id}`, body, 'sampling');
  }

  deleteBulkOrder(id: number): Promise<void> {
    return this.auth.authorized('DELETE', `/bulkorders/${id}`, undefined, 'sampling');
  }

  async getTracker(): Promise<SamplingRecord[]> {
    return this.getArray('/tracker?page=1&pageSize=100');
  }

  getPage(path: string, page: number, pageSize: number, search: string): Promise<SamplingRecord[]> {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (search.trim()) params.set('search', search.trim());
    return this.getArray(`${path}?${params.toString()}`);
  }

  async getStages(): Promise<SamplingRecord[]> {
    return this.getPagedArray('Stages');
  }

  private async getPagedArray(path: string): Promise<SamplingRecord[]> {
    const pageSize = 100;
    const allRecords: SamplingRecord[] = [];
    for (let page = 1; ; page++) {
      const records = await this.getArray(`${path}?page=${page}&pageSize=${pageSize}`);
      allRecords.push(...records);
      if (records.length < pageSize) return allRecords;
    }
  }

  private async getArray(path: string): Promise<SamplingRecord[]> {
    const records = await this.auth.authorized<SamplingRecord[]>('GET', `/${path.replace(/^\/+/, '')}`, undefined, 'sampling');
    if (!Array.isArray(records) || !records.every(record => record !== null && typeof record === 'object')) {
      throw new Error('The Sampling Service returned an invalid list.');
    }
    return records;
  }
}
