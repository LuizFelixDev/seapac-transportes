import { NextResponse } from 'next/server';
import { getGasStations, addGasStation, updateGasStation, deleteGasStation } from '@/lib/db';
import { isAdmin } from '@/lib/session';

const forbidden = () =>
  NextResponse.json({ error: 'Acesso negado. Apenas administradores podem gerenciar postos.' }, { status: 403 });

export async function GET() {
  try {
    return NextResponse.json(await getGasStations());
  } catch (error) {
    console.error('API Error (GET /api/gas-stations):', error);
    return NextResponse.json({ error: 'Erro ao buscar postos.' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    if (!(await isAdmin())) return forbidden();
    const body = await request.json();
    if (!body.name || !String(body.name).trim()) {
      return NextResponse.json({ error: 'Nome do posto é obrigatório.' }, { status: 400 });
    }
    return NextResponse.json(await addGasStation({ ...body, name: String(body.name).trim() }), { status: 201 });
  } catch (error) {
    console.error('API Error (POST /api/gas-stations):', error);
    return NextResponse.json({ error: 'Erro ao cadastrar posto.' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    if (!(await isAdmin())) return forbidden();
    const body = await request.json();
    if (!body.id) {
      return NextResponse.json({ error: 'ID do posto é obrigatório.' }, { status: 400 });
    }
    if (!body.name || !String(body.name).trim()) {
      return NextResponse.json({ error: 'Nome do posto é obrigatório.' }, { status: 400 });
    }
    const updated = await updateGasStation(body.id, {
      ...body,
      name: String(body.name).trim(),
      location: body.location ? String(body.location).trim() : '',
    });
    if (!updated) return NextResponse.json({ error: 'Posto não encontrado.' }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error) {
    console.error('API Error (PUT /api/gas-stations):', error);
    return NextResponse.json({ error: 'Erro ao atualizar posto.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    if (!(await isAdmin())) return forbidden();
    const id = new URL(request.url).searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'ID é obrigatório.' }, { status: 400 });
    const ok = await deleteGasStation(id);
    if (!ok) return NextResponse.json({ error: 'Posto não encontrado.' }, { status: 404 });
    return NextResponse.json({ message: 'Posto excluído com sucesso.' });
  } catch (error) {
    console.error('API Error (DELETE /api/gas-stations):', error);
    return NextResponse.json({ error: 'Erro ao excluir posto.' }, { status: 500 });
  }
}
