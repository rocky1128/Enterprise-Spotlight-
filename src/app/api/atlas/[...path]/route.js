import { NextResponse } from 'next/server';
import { getAtlasApiKey, getAtlasServerBaseUrl } from '../../../../lib/atlas';

function buildAtlasUrl(pathSegments, search = '') {
  const path = Array.isArray(pathSegments) ? pathSegments.join('/') : '';
  return `${getAtlasServerBaseUrl()}/v1/${path}${search}`;
}

function buildHeaders(extraHeaders = {}) {
  const headers = {
    Accept: 'application/json',
    ...extraHeaders,
  };
  const apiKey = getAtlasApiKey();

  if (apiKey) {
    headers['X-API-Key'] = apiKey;
  }

  return headers;
}

async function proxyAtlasRequest(method, request, params) {
  const url = buildAtlasUrl(params.path, request.nextUrl.search);
  const response = await fetch(url, {
    method,
    headers: buildHeaders(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
    body: method === 'POST' ? await request.text() : undefined,
    cache: 'no-store',
  });

  const body = await response.arrayBuffer();
  return new NextResponse(body, {
    status: response.status,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'application/json',
      'Cache-Control': response.headers.get('Cache-Control') || 'no-cache',
    },
  });
}

export async function GET(request, { params }) {
  return proxyAtlasRequest('GET', request, params);
}

export async function POST(request, { params }) {
  return proxyAtlasRequest('POST', request, params);
}
