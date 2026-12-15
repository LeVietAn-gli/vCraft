import linkStyles from '../components/Links.module.css'
import { ROUTES } from '../routing/paths.js'
import { t, localize, useLanguage } from '../i18n/index.js'
// File này làm gì: Tải dữ liệu, lưu hoặc xóa sản phẩm và điều phối form với album.
// Ai gọi file này: Các route tạo và sửa sản phẩm trong main.jsx.
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Dialog, Resource } from '../components/UI.jsx'
import { ProductAlbum } from './ProductAlbum.jsx'
import { ProductForm } from './ProductForm.jsx'

const endpoint = '/me/products'
const editorPath = ROUTES.artisan.products

// Quản lý trạng thái chung của sản phẩm và thông báo lỗi theo vùng thao tác.
function ProductWorkspace({ initial, workshop }) {
  useLanguage()
  const [product, setProduct] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState(false)
  const navigate = useNavigate()
  const path = initial ? endpoint + '/' + initial.id : endpoint
  const fieldErrors = Object.fromEntries(
    (failure?.error.details ?? []).map(({ field, message }) => [field.split('.')[0], message]),
  )

  // Khóa các nút ghi trong thời gian chờ và để lỗi xuất hiện đúng vùng.
  async function run(section, action) {
    if (busy) return
    setBusy(true)
    setFailure(null)
    setNotice('')
    try {
      await action()
    } catch (error) {
      setFailure({ section, error })
    } finally {
      setBusy(false)
    }
  }

  // Tạo xong thì mở trang sửa bằng ID do server cấp để có thể tải ảnh.
  function save(body) {
    run('form', async () => {
      const { data } = await apiFetch(path, { method: initial ? 'PATCH' : 'POST', body })
      if (initial) {
        setProduct(data)
        setNotice(t('products.productSaved'))
      } else {
        navigate(editorPath + '/' + data.id, { replace: true })
      }
    })
  }

  // Chỉ quay về danh sách nếu API xác nhận đã xóa.
  function remove() {
    setConfirm(false)
    run('form', async () => {
      await apiFetch(path, { method: 'DELETE' })
      navigate(editorPath)
    })
  }

  return (
    <div className="container narrow section stack">
      <p>
        <Link className={linkStyles.back} to={editorPath}>
          {t('products.backToWorkshopProducts')}
        </Link>
      </p>
      <h1>{localize(product ? product.name : t('products.addProduct'))}</h1>
      {localize(
        workshop.status !== 'APPROVED' ? (
          <p role="alert">{t('products.theWorkshopMustBeApprovedBeforeManagingProducts')}</p>
        ) : (
          <>
            {localize(
              failure?.section === 'form' && (
                <p className="error" role="alert">
                  {localize(failure.error.message)}
                </p>
              ),
            )}
            <ProductForm
              value={product}
              categories={workshop.categories.map(({ category }) => category)}
              busy={busy}
              errors={failure?.section === 'form' ? fieldErrors : {}}
              submit={save}
            />
            {localize(
              product && (
                <>
                  {localize(
                    product.status === 'VISIBLE' && (
                      <div>
                        <Button to={'/san-pham/' + product.slug} variant="secondary">
                          {' '}
                          {t('products.viewPublicPage')}{' '}
                        </Button>
                      </div>
                    ),
                  )}
                  <ProductAlbum
                    product={product}
                    path={path}
                    busy={busy}
                    maximumMb={workshop.maxUploadMb}
                    error={localize(failure?.section === 'album' ? failure.error : null)}
                    run={run}
                    updateImages={(images) => setProduct((current) => ({ ...current, images }))}
                  />
                  <div>
                    <Button variant="secondary" disabled={busy} onClick={() => setConfirm(true)}>
                      {' '}
                      {t('products.deleteProduct')}{' '}
                    </Button>
                  </div>
                </>
              ),
            )}
            <p role="status">{localize(notice)}</p>
          </>
        ),
      )}
      {localize(
        confirm && (
          <Dialog title={t('products.confirmProductDeletion')} close={() => setConfirm(false)}>
            <p>{t('products.productsLinkedToBatchesCanBeHiddenToPreserve')}</p>
            <Button disabled={busy} onClick={remove}>
              {' '}
              {t('community.confirmDeletion')}{' '}
            </Button>
          </Dialog>
        ),
      )}
    </div>
  )
}

// Tải sản phẩm theo ID khi mở trực tiếp trang sửa.
function ExistingProduct({ id, workshop }) {
  useLanguage()
  const state = useResource(endpoint + '/' + encodeURIComponent(id))
  return (
    <Resource state={state}>
      {(value) => <ProductWorkspace key={id} initial={value} workshop={workshop} />}
    </Resource>
  )
}

// Đọc hồ sơ xưởng để lấy trạng thái duyệt, danh mục và giới hạn tải ảnh.
export function ProductEditor() {
  useLanguage()
  const { id } = useParams()
  const workshop = useResource('/me/workshop')
  return (
    <Resource state={workshop}>
      {(value) =>
        id ? (
          <ExistingProduct id={id} workshop={value} />
        ) : (
          <ProductWorkspace key="create" initial={null} workshop={value} />
        )
      }
    </Resource>
  )
}
