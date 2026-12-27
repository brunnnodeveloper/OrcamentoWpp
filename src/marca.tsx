export const nomeProduto = 'Orçamento Whatsapp'
const marca = import.meta.env.BASE_URL + 'logo-brunnojob.png'

export function Marca({ contexto }: { contexto?: string }) {
  return <div className="marca">
    <img src={marca} alt="" width="44" height="44" />
    <div><strong>{nomeProduto}</strong>{contexto && <small>{contexto}</small>}</div>
  </div>
}

export function CreditoMarca() {
  return <a className="credito-marca" href="https://brunnojob.tech/" target="_blank" rel="noreferrer">Desenvolvido por brunnojob</a>
}
