import '@fontsource/be-vietnam-pro/vietnamese-400.css'
import '@fontsource/be-vietnam-pro/vietnamese-600.css'
import '@fontsource/be-vietnam-pro/latin-400.css'
import '@fontsource/be-vietnam-pro/latin-600.css'
import '@fontsource-variable/lora'
import './styles/tokens.css'
import './styles/global.css'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { ArtisanIntake } from './pages/RfqWorkflow.jsx'
import { CommunityNews, CommunityPost, communityPath } from './pages/CommunityNews.jsx'
import { AdminRfqDetail } from './pages/AdminAllocation.jsx'
import { AdminRfqList } from './pages/AdminRfqs.jsx'
import { AdminOrderDetail, AdminOrderList } from './pages/AdminOrders.jsx'
import Home from './pages/Home.jsx'
import WorkshopEditor from './pages/WorkshopEditor.jsx'
import { AccountForm, AccountMenu, AccountProvider, BuyerArea, RoleArea } from './buyer/Account.jsx'
import { BuyerDashboard, BuyerNotifications } from './buyer/BuyerHome.jsx'
import { BuyerProfile } from './buyer/BuyerProfile.jsx'
import { BuyerList } from './buyer/BuyerLists.jsx'
import { RfqDetail, OrderDetail } from './buyer/BuyerDetails.jsx'
import './buyer/Buyer.css'
import { ArtisanHome, artisanPath, invitationPath, taskPath } from './pages/ArtisanArea.jsx'
import { ArtisanInvitationDetail, ArtisanInvitationList } from './pages/ArtisanInvitations.jsx'
import { ArtisanTaskDetail, ArtisanTaskList } from './pages/ArtisanTasks.jsx'
import {
  AdminHome,
  AdminLayout,
  adminNewsPath,
  adminOrderPath,
  adminPath,
  adminRfqPath,
  adminWorkshopPath,
} from './pages/AdminArea.jsx'
import { AdminWorkshopDetail, AdminWorkshopList } from './pages/AdminWorkshops.jsx'
import { AdminNewsEditor, AdminNewsList } from './pages/AdminNews.jsx'
import { Village } from './pages/Village.jsx'
import { Trace, Workshop } from './pages/PublicPages.jsx'
import { Catalog, ProductDetail } from './pages/ProductPublic.jsx'
import { ProductEditor } from './pages/ProductEditor.jsx'
import { ProductManager } from './pages/ProductManager.jsx'
import { MilestoneAlbum, MilestoneIndex } from './pages/MilestoneAlbum.jsx'
import { RfqHandoff } from './pages/RfqHandoff.jsx'
import { BatchList, batchPath } from './pages/BatchList.jsx'
import { BatchEditor } from './pages/BatchEditor.jsx'
import { BatchQr } from './pages/BatchQr.jsx'

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AccountProvider>
      <a className="skip" href="#content">
        Đến nội dung chính
      </a>
      <header className="siteHeader">
        <nav className="container siteNav" aria-label="Điều hướng chính">
          <Link to="/" aria-label="Trang chủ vCraft">
            <img src="/brand/logo.svg" alt="" width="145" height="40" />
          </Link>
          <div className="actions">
            <Link to="/kham-pha">Khám phá</Link>
            <Link to="/lang-nghe">Làng nghề</Link>
            <Link to="/cong-dong">Cộng đồng</Link>
            <AccountMenu />
          </div>
        </nav>
      </header>
      <main id="content" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path={communityPath} element={<CommunityNews />} />
          <Route path={communityPath + '/:id'} element={<CommunityPost />} />
          <Route path="/kham-pha" element={<Catalog />} />
          <Route path="/san-pham/:slug" element={<ProductDetail />} />
          <Route path="/nghe-nhan/san-pham" element={<ProductManager />} />
          <Route path="/nghe-nhan/san-pham/tao" element={<ProductEditor />} />
          <Route path="/nghe-nhan/san-pham/:id" element={<ProductEditor />} />
          <Route path={batchPath} element={<BatchList />} />
          <Route path={batchPath + '/tao'} element={<BatchEditor />} />
          <Route path={batchPath + '/:id'} element={<BatchEditor />} />
          <Route path={batchPath + '/:id/qr'} element={<BatchQr />} />
          <Route path="/nghe-nhan/anh-nhat-ky" element={<MilestoneIndex />} />
          <Route path="/nghe-nhan/anh-nhat-ky/:id" element={<MilestoneAlbum />} />
          <Route element={<RoleArea role="ARTISAN" title="Khu vực nghệ nhân" />}>
            <Route path={artisanPath} element={<ArtisanHome />} />
            <Route path={artisanPath + '/nhan-rfq'} element={<ArtisanIntake />} />
            <Route path={invitationPath} element={<ArtisanInvitationList />} />
            <Route path={invitationPath + '/:id'} element={<ArtisanInvitationDetail />} />
            <Route path={taskPath} element={<ArtisanTaskList />} />
            <Route path={taskPath + '/:id'} element={<ArtisanTaskDetail />} />
          </Route>
          <Route path={adminPath} element={<RoleArea role="ADMIN" title="Khu vực quản trị" />}>
            <Route element={<AdminLayout />}>
              <Route index element={<AdminHome />} />
              <Route path={adminWorkshopPath} element={<AdminWorkshopList />} />
              <Route path={adminWorkshopPath + '/:id'} element={<AdminWorkshopDetail />} />
              <Route path={adminRfqPath} element={<AdminRfqList />} />
              <Route path={adminRfqPath + '/:id'} element={<AdminRfqDetail />} />
              <Route path={adminOrderPath} element={<AdminOrderList />} />
              <Route path={adminOrderPath + '/:id'} element={<AdminOrderDetail />} />
              <Route path={adminNewsPath} element={<AdminNewsList />} />
              <Route path={adminNewsPath + '/tao'} element={<AdminNewsEditor />} />
              <Route path={adminNewsPath + '/:id'} element={<AdminNewsEditor />} />
            </Route>
          </Route>
          <Route path="/buyer" element={<BuyerArea />}>
            <Route index element={<BuyerDashboard />} />
            <Route path="profile" element={<BuyerProfile />} />
            <Route path="notifications" element={<BuyerNotifications />} />
            <Route path="moi" element={<RfqHandoff />} />
            <Route path="rfqs" element={<BuyerList />} />
            <Route path="rfqs/:id" element={<RfqDetail />} />
            <Route path="rfqs/:id/sua" element={<RfqHandoff />} />
            <Route path="nhap" element={<BuyerList />} />
            <Route path="nhap/:id" element={<RfqDetail />} />
            <Route path="orders" element={<BuyerList orders />} />
            <Route path="orders/:id" element={<OrderDetail />} />
            <Route path="rfq" element={<BuyerList />} />
            <Route path="rfq/tao" element={<RfqHandoff />} />
            <Route path="rfq/:id" element={<RfqDetail />} />
            <Route path="rfq/:id/sua" element={<RfqHandoff />} />
            <Route path="don-hang" element={<BuyerList orders />} />
            <Route path="don-hang/:id" element={<OrderDetail />} />
          </Route>
          <Route path="/lang-nghe" element={<Village />} />
          <Route path="/xuong/:slug" element={<Workshop />} />
          <Route path="/truy-xuat/:maLo" element={<Trace />} />
          <Route path="/nghe-nhan/ho-so" element={<WorkshopEditor />} />
          <Route path="/dang-nhap" element={<AccountForm key="login" />} />
          <Route path="/dang-nhap/demo" element={<AccountForm key="demo" demo />} />
          <Route path="/dang-ky" element={<AccountForm key="register" register />} />
          <Route
            path="*"
            element={
              <div className="container section">
                <h1>Không tìm thấy trang</h1>
                <Link to="/">Về trang chủ</Link>
              </div>
            }
          />
        </Routes>
      </main>
      <footer className="siteFooter">
        <div className="container">
          <p>vCraft · Tinh hoa làng nghề, muôn phương lan tỏa</p>
        </div>
      </footer>
    </AccountProvider>
  </BrowserRouter>,
)
