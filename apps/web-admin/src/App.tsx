import { FormEvent, ReactNode, useEffect, useState } from "react";
import {
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams
} from "react-router-dom";
import {
  AdminImpersonationLog,
  AdminAssetItem,
  AdminAssetSummary,
  AdminOverviewCard,
  AdminTableMeta,
  AdminTableRow,
  AdminUserDetail,
  AdminUserListItem,
  AuthUser,
  GuestSessionItem,
  bulkDeleteAdminTableRows,
  clearAdminBucket,
  clearAdminOrphanObjects,
  clearAdminSession,
  createAdminImpersonation,
  deleteAdminAsset,
  deleteAdminUser,
  deleteInactiveAdminGuestSessionsByRange,
  deleteAdminTableRow,
  fetchAdminAssetSummary,
  fetchAdminOverview,
  fetchAdminTableMeta,
  fetchCurrentAdmin,
  getAdminSession,
  getAdminUserDetail,
  listAdminImpersonationLogs,
  listAdminAssets,
  listAdminGuestSessions,
  listAdminTableRows,
  listAdminUsers,
  loginAdmin,
  revokeAdminGuestSessionsByRange,
  revokeAdminGuestSession,
  updateAdminTableRow
} from "./admin-client";

type BootState = "loading" | "ready" | "guest";

interface ConfirmState {
  title: string;
  description: string;
  confirmText: string;
  tone?: "danger" | "primary";
  onConfirm: () => Promise<void>;
}

interface EditState {
  table: AdminTableMeta;
  row: AdminTableRow;
}

interface RangeState {
  startAt: string;
  endAt: string;
}

const NAV_ITEMS = [
  { to: "/overview", label: "总览" },
  { to: "/users", label: "用户列表" },
  { to: "/assets", label: "项目资源" },
  { to: "/database", label: "数据库管理" },
  { to: "/guest-sessions", label: "Guest 会话" }
];

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/*" element={<ProtectedAdminApp />} />
    </Routes>
  );
}

function ProtectedAdminApp() {
  const navigate = useNavigate();
  const [bootState, setBootState] = useState<BootState>("loading");
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const session = await fetchCurrentAdmin();

        if (cancelled) {
          return;
        }

        if (!session) {
          setBootState("guest");
          setCurrentUser(null);
          return;
        }

        setCurrentUser(session.user);
        setBootState("ready");
      } catch {
        clearAdminSession();
        if (!cancelled) {
          setCurrentUser(null);
          setBootState("guest");
        }
      }
    }

    bootstrap();

    return () => {
      cancelled = true;
    };
  }, []);

  if (bootState === "loading") {
    return <LoadingScreen title="正在校验管理员身份" subtitle="稍等一下，我们把后台权限接好。" />;
  }

  if (bootState === "guest" || !currentUser) {
    return <Navigate to="/login" replace />;
  }

  return (
    <AdminShell
      currentUser={currentUser}
      onLogout={() => {
        clearAdminSession();
        setCurrentUser(null);
        setBootState("guest");
        navigate("/login", { replace: true });
      }}
    >
      <Routes>
        <Route path="/" element={<Navigate to="/overview" replace />} />
        <Route path="/overview" element={<OverviewPage />} />
        <Route path="/users" element={<UsersPage />} />
        <Route path="/users/:userId" element={<UserDetailPage />} />
        <Route path="/assets" element={<AssetsPage />} />
        <Route path="/database" element={<DatabasePage />} />
        <Route path="/guest-sessions" element={<GuestSessionsPage />} />
      </Routes>
    </AdminShell>
  );
}

function LoginPage() {
  const navigate = useNavigate();
  const existingSession = getAdminSession();
  const [username, setUsername] = useState(existingSession?.user.username ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (existingSession) {
    return <Navigate to="/overview" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      await loginAdmin({ username, password });
      navigate("/overview", { replace: true });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "管理员登录失败。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-auth-screen">
      <div className="admin-auth-orb admin-auth-orb-left" />
      <div className="admin-auth-orb admin-auth-orb-right" />
      <main className="admin-auth-card">
        <p className="admin-eyebrow">CatchMemory Console</p>
        <h1 className="admin-title">后台管理端</h1>
        <p className="admin-subtitle">
          这里处理用户审查、资源巡检、数据库运维与 Guest 会话管控。
        </p>

        <form className="admin-auth-form" onSubmit={handleSubmit}>
          <label className="field-group">
            <span>管理员账号</span>
            <input
              className="field-input"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="请输入管理员用户名"
            />
          </label>

          <label className="field-group">
            <span>登录密码</span>
            <input
              className="field-input"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="请输入登录密码"
            />
          </label>

          {error ? <p className="form-error">{error}</p> : null}

          <button className="primary-button admin-auth-button" type="submit" disabled={loading}>
            {loading ? "登录中..." : "进入后台"}
          </button>
        </form>
      </main>
    </div>
  );
}

function AdminShell(props: {
  currentUser: AuthUser;
  onLogout: () => void;
  children: ReactNode;
}) {
  const location = useLocation();

  return (
    <div className="admin-app-shell">
      <div className="admin-app-glow admin-app-glow-left" />
      <div className="admin-app-glow admin-app-glow-right" />

      <div className="admin-scene-frame">
        <header className="admin-header">
          <div>
            <p className="admin-eyebrow">撷忆 · Admin</p>
            <h1 className="admin-header-title">运营与巡检后台</h1>
            <p className="admin-header-subtitle">
              当前登录：{props.currentUser.username}，我们把日常排查和操作统一收在这里。
            </p>
          </div>

          <button className="ghost-button" type="button" onClick={props.onLogout}>
            退出登录
          </button>
        </header>

        <nav className="admin-nav">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              className={({ isActive }) =>
                `admin-nav-link${isActive || location.pathname.startsWith(`${item.to}/`) ? " is-active" : ""}`
              }
              to={item.to}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="admin-content">{props.children}</div>
      </div>
    </div>
  );
}

function OverviewPage() {
  const [cards, setCards] = useState<AdminOverviewCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const nextCards = await fetchAdminOverview();
        if (!cancelled) {
          setCards(nextCards);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "后台总览加载失败。");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="page-section">
      <SectionHeading
        title="运行总览"
        subtitle="先快速看清当前数据量，再决定进入哪个操作页。"
      />

      {error ? <InlineError text={error} /> : null}

      <div className="overview-grid">
        {loading
          ? Array.from({ length: 6 }).map((_, index) => (
              <div className="metric-card is-loading" key={`loading-${index}`} />
            ))
          : cards.map((card) => (
              <article className="metric-card" key={card.key}>
                <p className="metric-label">{card.label}</p>
                <strong className="metric-value">
                  {card.value === null ? "暂不可用" : card.value}
                </strong>
              </article>
            ))}
      </div>

      <div className="feature-grid">
        <article className="panel-card">
          <h3>用户列表</h3>
          <p>查看注册账号、最近登录、资料完整度和密码哈希。</p>
        </article>
        <article className="panel-card">
          <h3>项目资源</h3>
          <p>统计 Bucket 对象数量，按时间段巡检图片并执行删除。</p>
        </article>
        <article className="panel-card">
          <h3>数据库管理</h3>
          <p>按表查看指定时间范围内的记录，支持修改、删除和批量清理。</p>
        </article>
        <article className="panel-card">
          <h3>Guest 会话</h3>
          <p>排查过期或异常来访会话，并在必要时手动强制失效。</p>
        </article>
      </div>
    </section>
  );
}

function UsersPage() {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState("");
  const [items, setItems] = useState<AdminUserListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load(nextKeyword?: string) {
    setLoading(true);
    setError("");

    try {
      const rows = await listAdminUsers(nextKeyword ?? keyword);
      setItems(rows);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "用户列表加载失败。");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="page-section">
      <SectionHeading
        title="用户列表"
        subtitle="点击任意用户卡片可以进入详情页，查看访问时间、账号资料，并在确认身份后删除账号及关联数据。"
      />

      <div className="toolbar-card">
        <label className="field-group field-group-inline">
          <span>搜索用户</span>
          <input
            className="field-input"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="用户名 / 真实姓名 / 手机号"
          />
        </label>
        <button className="primary-button" type="button" onClick={() => load()}>
          搜索
        </button>
      </div>

      {error ? <InlineError text={error} /> : null}

      {loading ? (
        <LoadingCard text="正在加载用户列表..." />
      ) : items.length === 0 ? (
        <EmptyCard title="没有找到匹配用户" subtitle="可以换个关键词再试一次。" />
      ) : (
        <div className="list-stack">
          {items.map((item) => (
            <button
              className="list-card button-reset"
              key={item.id}
              type="button"
              onClick={() => navigate(`/users/${item.id}`)}
            >
              <div className="list-card-main">
                <div>
                  <div className="title-row">
                    <h3>{item.realName || item.username}</h3>
                    <StatusPill text={item.role === "admin" ? "管理员" : "普通用户"} tone="primary" />
                    <StatusPill
                      text={item.status}
                      tone={item.status === "ACTIVE" ? "success" : "danger"}
                    />
                  </div>
                  <p className="muted-line">@{item.username}</p>
                  <p className="muted-line">{item.phone || "未填写手机号"}</p>
                </div>

                <div className="meta-chip-row">
                  <span className="meta-chip">项目 {item.projectCount}</span>
                  <span className="meta-chip">资源 {item.assetCount}</span>
                  <span className="meta-chip">最近登录 {formatDateTime(item.lastLoginAt)}</span>
                  <span className="meta-chip">距上次访问 {formatElapsedSince(item.lastLoginAt)}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function UserDetailPage() {
  const navigate = useNavigate();
  const { userId } = useParams();
  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [impersonationLogs, setImpersonationLogs] = useState<AdminImpersonationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [error, setError] = useState("");
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!userId) {
        setError("缺少用户 ID。");
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadingLogs(true);
      setError("");

      try {
        const [nextUser, nextLogs] = await Promise.all([
          getAdminUserDetail(userId),
          listAdminImpersonationLogs(userId)
        ]);
        if (!cancelled) {
          setUser(nextUser);
          setImpersonationLogs(nextLogs);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "用户详情加载失败。");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoadingLogs(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return (
      <section className="page-section">
        <div className="page-action-row">
          <button className="ghost-button" type="button" onClick={() => navigate("/users")}>
            返回用户列表
          </button>
          {user ? (
            <button
              className="primary-button"
              type="button"
              onClick={() =>
                setConfirmState({
                  title: "代入该用户登录？",
                  description:
                    "这会生成一个短时效的管理员代入链接，并在新标签页静默进入该用户视角，代入记录只会保留在管理员后台。",
                  confirmText: "确认代入登录",
                  tone: "primary",
                  onConfirm: async () => {
                    const result = await createAdminImpersonation(user.id);
                    window.open(result.loginUrl, "_blank", "noopener,noreferrer");
                    const nextLogs = await listAdminImpersonationLogs(user.id);
                    setImpersonationLogs(nextLogs);
                  }
                })
              }
            >
              代入该用户
            </button>
          ) : null}
          {user ? (
            <button
              className="danger-button"
              disabled={user.isSuperAdmin}
              type="button"
              onClick={() =>
                setConfirmState({
                  title: "删除该账号及所有关联信息？",
                  description: `即将删除 ${user.realName || user.username}（@${user.username}）的账号、资料、项目、邀请、留言、Guest 会话、资源记录，并尝试删除其关联 OSS 图片。此操作不可撤销。`,
                  confirmText: "确认删除账号",
                  tone: "danger",
                  onConfirm: async () => {
                    await deleteAdminUser(user.id);
                    navigate("/users", { replace: true });
                  }
                })
              }
            >
              {user.isSuperAdmin ? "超级管理员不可删除" : "删除账号及关联信息"}
            </button>
          ) : null}
        </div>

        {error ? <InlineError text={error} /> : null}

      {loading ? (
        <LoadingCard text="正在加载用户详情..." />
      ) : !user ? (
        <EmptyCard title="未找到用户详情" subtitle="这个用户可能已经被删除。" />
      ) : (
        <div className="detail-stack">
          <article className="hero-detail-card">
            <div className="hero-avatar-wrap">
              {user.avatarUrl ? (
                <img alt={user.username} className="hero-avatar" src={user.avatarUrl} />
              ) : (
                <div className="hero-avatar hero-avatar-fallback">
                  {user.realName?.slice(0, 1) || user.username.slice(0, 1)}
                </div>
              )}
            </div>

            <div className="hero-detail-content">
              <div className="title-row">
                <h2>{user.realName || user.username}</h2>
                <StatusPill text={user.role === "admin" ? "管理员" : "普通用户"} tone="primary" />
                <StatusPill text={user.status} tone={user.status === "ACTIVE" ? "success" : "danger"} />
              </div>
              <p className="muted-line">@{user.username}</p>
              <p className="muted-line">最近登录：{formatDateTime(user.lastLoginAt)}</p>
              <p className="muted-line">距上次访问：{formatElapsedSince(user.lastLoginAt)}</p>

              <div className="meta-chip-row">
                <span className="meta-chip">项目 {user.projectCount}</span>
                <span className="meta-chip">资源 {user.assetCount}</span>
                <span className="meta-chip">Guest 会话 {user.guestSessionCount}</span>
                {user.isSuperAdmin ? <span className="meta-chip">超级管理员保护</span> : null}
              </div>
            </div>
          </article>

          <div className="detail-grid">
            <article className="panel-card">
              <h3>登录信息</h3>
              <InfoTable
                rows={[
                  ["用户 ID", user.id],
                  ["手机号", user.phone || "未填写"],
                  ["账号类型", user.role === "admin" ? "管理员" : "普通用户"],
                  ["状态", user.status],
                  ["最近登录", formatDateTime(user.lastLoginAt)],
                  ["距上次访问", formatElapsedSince(user.lastLoginAt)],
                  ["账号创建时间", formatDateTime(user.createdAt)],
                  ["账号更新时间", formatDateTime(user.updatedAt)]
                ]}
              />
            </article>

            <article className="panel-card">
              <h3>资料信息</h3>
              <InfoTable
                rows={[
                  ["真实姓名", user.realName || "未填写"],
                  ["性别", user.gender || "未填写"],
                  ["生日", formatDateTime(user.birthday)],
                  ["头像资源 ID", user.avatarAssetId || "未绑定"],
                  ["资料创建时间", formatDateTime(user.profileCreatedAt)],
                  ["资料更新时间", formatDateTime(user.profileUpdatedAt)]
                ]}
              />
            </article>
          </div>

            <article className="panel-card">
              <h3>密码信息</h3>
              <p className="muted-paragraph">
                系统只能展示密码哈希摘要，无法反推出原始密码。这是正常的安全设计。
              </p>
              <pre className="hash-block">{user.passwordHash}</pre>
            </article>

            <article className="panel-card">
              <h3>管理员代入记录</h3>
              <p className="muted-paragraph">
                这里记录管理员为排查异常而代入该用户视角的行为，用户端不会显示提示，记录只保留在后台。
              </p>

              {loadingLogs ? (
                <LoadingCard text="正在加载代入记录..." compact />
              ) : impersonationLogs.length === 0 ? (
                <EmptyCard title="暂无代入记录" subtitle="后续从这里可以追溯管理员代入的时间和状态。" />
              ) : (
                <div className="list-stack nested-list-stack">
                  {impersonationLogs.map((log) => (
                    <article className="list-card compact-list-card" key={log.id}>
                      <div className="list-card-main">
                        <div>
                          <div className="title-row">
                            <h3>{log.adminUsername}</h3>
                            <StatusPill
                              text={log.status}
                              tone={
                                log.status === "ACTIVATED"
                                  ? "success"
                                  : log.status === "PENDING"
                                    ? "primary"
                                    : log.status === "REVOKED"
                                      ? "danger"
                                      : "muted"
                              }
                            />
                          </div>
                          <p className="muted-line">目标用户：{log.targetUsername}</p>
                        </div>

                        <div className="meta-chip-row">
                          <span className="meta-chip">签发 {formatDateTime(log.issuedAt)}</span>
                          <span className="meta-chip">激活 {formatDateTime(log.activatedAt)}</span>
                          <span className="meta-chip">过期 {formatDateTime(log.expiresAt)}</span>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </article>
          </div>
        )}

        <ConfirmDialog state={confirmState} onClose={() => setConfirmState(null)} />
      </section>
    );
  }

function AssetsPage() {
  const defaultRange = createDefaultRange(30);
  const [summary, setSummary] = useState<AdminAssetSummary | null>(null);
  const [range, setRange] = useState<RangeState>(defaultRange);
  const [items, setItems] = useState<AdminAssetItem[]>([]);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  async function loadSummary() {
    setLoadingSummary(true);

    try {
      const nextSummary = await fetchAdminAssetSummary();
      setSummary(nextSummary);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "资源统计加载失败。");
    } finally {
      setLoadingSummary(false);
    }
  }

  async function loadAssets() {
    setLoadingAssets(true);
    setError("");
    setNotice("");

    try {
      const nextItems = await listAdminAssets(range.startAt, range.endAt);
      setItems(nextItems);
      setLoaded(true);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "图片资源加载失败。");
    } finally {
      setLoadingAssets(false);
    }
  }

  useEffect(() => {
    loadSummary();
  }, []);

  return (
    <section className="page-section">
      <SectionHeading
        title="项目资源"
        subtitle="这里按时间段加载已经入库的图片资源，并同步处理 OSS 文件删除。"
      />

      {error ? <InlineError text={error} /> : null}
      {notice ? <InlineSuccess text={notice} /> : null}

      <div className="overview-grid">
        {loadingSummary || !summary ? (
          Array.from({ length: 5 }).map((_, index) => (
            <div className="metric-card is-loading" key={`metric-${index}`} />
          ))
        ) : (
          <>
            <article className="metric-card">
              <p className="metric-label">数据库资源记录</p>
              <strong className="metric-value">{summary.indexedAssetCount}</strong>
            </article>
            <article className="metric-card">
              <p className="metric-label">已登记图片数</p>
              <strong className="metric-value">{summary.indexedImageCount}</strong>
            </article>
            <article className="metric-card">
              <p className="metric-label">数据库孤立图片</p>
              <strong className="metric-value">{summary.orphanAssetCount}</strong>
            </article>
            <article className="metric-card">
              <p className="metric-label">OSS 当前对象数</p>
              <strong className="metric-value">
                {summary.bucketObjectCount === null ? "暂不可用" : summary.bucketObjectCount}
              </strong>
            </article>
            <article className="metric-card">
              <p className="metric-label">OSS 孤立对象</p>
              <strong className="metric-value">
                {summary.orphanBucketObjectCount === null ? "暂不可用" : summary.orphanBucketObjectCount}
              </strong>
            </article>
          </>
        )}
      </div>

      <div className="toolbar-card toolbar-card-wrap">
        <button
          className="primary-button"
          type="button"
          onClick={() =>
            setConfirmState({
              title: "清除 OSS 孤立图片？",
              description:
                "这只会删除 OSS Bucket 中没有对应 assets 数据库记录的对象，适合清理上传成功但数据库写入失败后残留的异常图片。",
              confirmText: "确认清除孤立图片",
              tone: "primary",
              onConfirm: async () => {
                const result = await clearAdminOrphanObjects();
                setNotice(
                  `已清除 ${result.bucketDeletedCount} 个 OSS 孤立对象，${result.bucketMissingCount} 个对象已不存在。`
                );
                await loadSummary();
              }
            })
          }
        >
          清除异常孤立图片
        </button>
        <button
          className="danger-button"
          type="button"
          onClick={() =>
            setConfirmState({
              title: "清空整个 OSS 资源库？",
              description:
                "这会删除 Bucket 中所有文件，并同步清空数据库里的资源记录、头像引用和项目封面引用。这个动作不可撤销。",
              confirmText: "确认清空 OSS",
              tone: "danger",
              onConfirm: async () => {
                await clearAdminBucket();
                setItems([]);
                setLoaded(false);
                await loadSummary();
              }
            })
          }
        >
          清空 OSS 库
        </button>
        <label className="field-group field-group-inline">
          <span>开始日期</span>
          <input
            className="field-input"
            type="date"
            value={range.startAt}
            onChange={(event) => setRange((current) => ({ ...current, startAt: event.target.value }))}
          />
        </label>
        <label className="field-group field-group-inline">
          <span>结束日期</span>
          <input
            className="field-input"
            type="date"
            value={range.endAt}
            onChange={(event) => setRange((current) => ({ ...current, endAt: event.target.value }))}
          />
        </label>
        <button className="primary-button" type="button" onClick={loadAssets}>
          {loadingAssets ? "加载中..." : "加载对应图片"}
        </button>
      </div>

      {!loaded ? (
        <EmptyCard title="默认不自动加载文件" subtitle="先选择时间段，再点击按钮加载图片资源。" />
      ) : loadingAssets ? (
        <LoadingCard text="正在读取资源图片..." />
      ) : items.length === 0 ? (
        <EmptyCard title="当前时间段没有图片" subtitle="可以扩大时间范围后再试一次。" />
      ) : (
        <div className="asset-grid">
          {items.map((item) => (
            <article className="asset-card" key={item.id}>
              <div className="asset-image-wrap">
                <img alt={item.originalName || item.objectKey} className="asset-image" src={item.url} />
                {item.isOrphaned ? <span className="asset-corner-tag">异常孤立</span> : null}
              </div>

              <div className="asset-card-body">
                <p className="asset-title">{item.originalName || "未命名图片"}</p>
                <p className="asset-subtitle">{item.ownerUsername || "未绑定拥有者"}</p>
                <div className="asset-meta-list">
                  <span>创建：{formatDateTime(item.createdAt)}</span>
                  <span>大小：{formatBytes(item.byteSize)}</span>
                  <span>头像引用：{item.avatarRefCount}</span>
                  <span>项目引用：{item.projectRefCount}</span>
                </div>

                <button
                  className="danger-button"
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      title: "删除该图片资源？",
                      description:
                        "这会同步清理数据库中的资源记录，并尝试从 OSS 删除对象；相关头像或项目封面引用会被置空。",
                      confirmText: "确认删除",
                      tone: "danger",
                      onConfirm: async () => {
                        await deleteAdminAsset(item.id);
                        setItems((current) => current.filter((entry) => entry.id !== item.id));
                        await loadSummary();
                      }
                    })
                  }
                >
                  删除图片
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog state={confirmState} onClose={() => setConfirmState(null)} />
    </section>
  );
}

function DatabasePage() {
  const navigate = useNavigate();
  const defaultRange = createDefaultRange(7);
  const [tables, setTables] = useState<AdminTableMeta[]>([]);
  const [selectedTableName, setSelectedTableName] = useState<string>("");
  const [range, setRange] = useState<RangeState>(defaultRange);
  const [rows, setRows] = useState<AdminTableRow[]>([]);
  const [loadingTables, setLoadingTables] = useState(true);
  const [loadingRows, setLoadingRows] = useState(false);
  const [rowsLoaded, setRowsLoaded] = useState(false);
  const [error, setError] = useState("");
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [editState, setEditState] = useState<EditState | null>(null);

  const selectedTable = tables.find((table) => table.name === selectedTableName) ?? null;

  useEffect(() => {
    let cancelled = false;

    async function loadMeta() {
      setLoadingTables(true);

      try {
        const nextTables = await fetchAdminTableMeta();

        if (!cancelled) {
          setTables(nextTables);
          setSelectedTableName((current) => current || nextTables[0]?.name || "");
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "数据表配置加载失败。");
        }
      } finally {
        if (!cancelled) {
          setLoadingTables(false);
        }
      }
    }

    loadMeta();
    return () => {
      cancelled = true;
    };
  }, []);

  async function loadRows() {
    if (!selectedTable) {
      return;
    }

    setLoadingRows(true);
    setError("");

    try {
      const payload = await listAdminTableRows(selectedTable.name, range.startAt, range.endAt);
      setRows(payload.items);
      setRowsLoaded(true);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "数据表记录加载失败。");
    } finally {
      setLoadingRows(false);
    }
  }

  return (
    <section className="page-section">
      <SectionHeading
        title="数据库管理"
        subtitle="左侧是预先写好的数据表说明，右侧按时间段读取、编辑、删除和批量清理记录。"
      />

      {error ? <InlineError text={error} /> : null}

      <div className="database-layout">
        <aside className="database-sidebar">
          <div className="panel-card sidebar-panel">
            <h3>全部数据表</h3>
            {loadingTables ? (
              <LoadingCard text="正在加载表说明..." compact />
            ) : (
              <div className="table-list">
                {tables.map((table) => (
                  <button
                    className={`table-list-item button-reset${
                      table.name === selectedTableName ? " is-active" : ""
                    }`}
                    key={table.name}
                    type="button"
                    onClick={() => {
                      setSelectedTableName(table.name);
                      setRows([]);
                      setRowsLoaded(false);
                    }}
                  >
                    <strong>{table.label}</strong>
                    <span>{table.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        <div className="database-main">
          {!selectedTable ? (
            <EmptyCard title="请选择一张数据表" subtitle="左侧点中表名后，右侧才会显示操作区。" />
          ) : (
            <>
              <article className="panel-card">
                <h3>{selectedTable.label}</h3>
                <p className="muted-paragraph">{selectedTable.description}</p>
                <div className="column-chip-grid">
                  {selectedTable.columns.map((column) => (
                    <div className="column-chip" key={column.name}>
                      <strong>{column.label}</strong>
                      <span>{column.name}</span>
                      <small>{column.description}</small>
                    </div>
                  ))}
                </div>
              </article>

              <div className="toolbar-card toolbar-card-wrap">
                <label className="field-group field-group-inline">
                  <span>开始日期</span>
                  <input
                    className="field-input"
                    type="date"
                    value={range.startAt}
                    onChange={(event) =>
                      setRange((current) => ({ ...current, startAt: event.target.value }))
                    }
                  />
                </label>
                <label className="field-group field-group-inline">
                  <span>结束日期</span>
                  <input
                    className="field-input"
                    type="date"
                    value={range.endAt}
                    onChange={(event) =>
                      setRange((current) => ({ ...current, endAt: event.target.value }))
                    }
                  />
                </label>
                <button className="primary-button" type="button" onClick={loadRows}>
                  {loadingRows ? "加载中..." : "加载该时间段记录"}
                </button>
                <button
                  className="danger-button"
                  disabled={!selectedTable.supportsBulkDelete}
                  title={
                    selectedTable.supportsBulkDelete
                      ? undefined
                      : "该表不支持批量删除。用户账号请进入用户详情页确认后删除。"
                  }
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      title: `批量删除 ${selectedTable.label}？`,
                      description:
                        "这会删除当前时间范围内最多 200 条记录。这个动作风险较高，请确认时间范围没有选错。",
                      confirmText: "确认一键删除",
                      tone: "danger",
                      onConfirm: async () => {
                        await bulkDeleteAdminTableRows(selectedTable.name, range.startAt, range.endAt);
                        setRows([]);
                        setRowsLoaded(false);
                      }
                    })
                  }
                >
                  {selectedTable.supportsBulkDelete ? "一键删除当前时间段" : "该表不支持批量删除"}
                </button>
              </div>

              {!rowsLoaded ? (
                <EmptyCard
                  title="默认不自动加载表记录"
                  subtitle="这样可以避免一进后台就把大量数据直接刷出来。"
                />
              ) : loadingRows ? (
                <LoadingCard text="正在读取表记录..." />
              ) : rows.length === 0 ? (
                <EmptyCard title="当前时间段没有记录" subtitle="可以换一个时间范围后再加载。" />
              ) : (
                <div className="list-stack">
                  {rows.map((row) => {
                    const rowId = String(row[selectedTable.primaryKey] ?? "");
                    return (
                      <article className="panel-card row-card" key={rowId}>
                        <div className="row-card-header">
                          <div>
                            <h4>{selectedTable.label} 记录</h4>
                            <p className="muted-line">主键：{rowId}</p>
                          </div>
                          <div className="inline-actions">
                            <button
                              className="ghost-button"
                              type="button"
                              onClick={() => setEditState({ table: selectedTable, row })}
                            >
                              修改
                            </button>
                            {selectedTable.name === "users" ? (
                              <button
                                className="primary-button"
                                type="button"
                                onClick={() => navigate(`/users/${rowId}`)}
                              >
                                去用户详情删除
                              </button>
                            ) : (
                              <button
                                className="danger-button"
                                type="button"
                                onClick={() =>
                                  setConfirmState({
                                    title: `删除这条 ${selectedTable.label} 记录？`,
                                    description:
                                      "这是数据库层面的直接删除，请确认你知道这条记录会影响到哪些业务关系。",
                                    confirmText: "确认删除",
                                    tone: "danger",
                                    onConfirm: async () => {
                                      await deleteAdminTableRow(selectedTable.name, rowId);
                                      setRows((current) =>
                                        current.filter(
                                          (currentRow) =>
                                            String(currentRow[selectedTable.primaryKey] ?? "") !== rowId
                                        )
                                      );
                                    }
                                  })
                                }
                              >
                                删除
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="row-value-grid">
                          {selectedTable.columns.map((column) => (
                            <div className="row-value-item" key={`${rowId}-${column.name}`}>
                              <span>{column.label}</span>
                              <strong>{renderUnknownValue(row[column.name])}</strong>
                            </div>
                          ))}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <ConfirmDialog state={confirmState} onClose={() => setConfirmState(null)} />
      <EditRowDialog
        state={editState}
        onClose={() => setEditState(null)}
        onSaved={(row) => {
          if (!editState) {
            return;
          }

          setRows((current) =>
            current.map((entry) =>
              String(entry[editState.table.primaryKey] ?? "") ===
              String(row?.[editState.table.primaryKey] ?? "")
                ? row ?? entry
                : entry
            )
          );
        }}
      />
    </section>
  );
}

function GuestSessionsPage() {
  const defaultRange = createDefaultRange(30);
  const [range, setRange] = useState<RangeState>(defaultRange);
  const [status, setStatus] = useState<"ACTIVE" | "EXPIRED" | "REVOKED" | "ALL">("ALL");
  const [items, setItems] = useState<GuestSessionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  async function load() {
    setLoading(true);
    setError("");

    try {
        const rows = await listAdminGuestSessions({
          startAt: range.startAt,
          endAt: range.endAt,
          status
        });
        setItems(rows);
        setLoaded(true);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Guest 会话加载失败。");
      } finally {
        setLoading(false);
      }
    }

  return (
    <section className="page-section">
      <SectionHeading
        title="Guest 会话"
        subtitle="用来查看朋友访问会话的状态、过期时间和是否被手动撤销。"
      />

      <div className="toolbar-card toolbar-card-wrap">
        <label className="field-group field-group-inline">
          <span>开始日期</span>
          <input
            className="field-input"
            type="date"
            value={range.startAt}
            onChange={(event) => setRange((current) => ({ ...current, startAt: event.target.value }))}
          />
        </label>
        <label className="field-group field-group-inline">
          <span>结束日期</span>
          <input
            className="field-input"
            type="date"
            value={range.endAt}
            onChange={(event) => setRange((current) => ({ ...current, endAt: event.target.value }))}
          />
        </label>
        <label className="field-group field-group-inline">
          <span>状态</span>
          <select
            className="field-input field-select"
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as "ACTIVE" | "EXPIRED" | "REVOKED" | "ALL")
            }
          >
            <option value="ALL">全部状态</option>
            <option value="ACTIVE">活跃</option>
            <option value="EXPIRED">已过期</option>
            <option value="REVOKED">已撤销</option>
          </select>
        </label>
        <button className="primary-button" type="button" onClick={load}>
          {loading ? "查询中..." : "查询会话列表"}
        </button>
        <button
          className="danger-button"
          type="button"
          onClick={() =>
            setConfirmState({
              title: "将当前时间段内全部活跃会话设为失效？",
              description:
                "这会把所选时间范围内还在有效期的 Guest 会话统一强制失效，朋友需要重新用邀请链接兑换身份。",
              confirmText: "确认全部失效",
              tone: "danger",
              onConfirm: async () => {
                await revokeAdminGuestSessionsByRange(range.startAt, range.endAt);
                await load();
              }
            })
          }
        >
          全部失效
        </button>
        <button
          className="ghost-button"
          type="button"
          onClick={() =>
            setConfirmState({
              title: "删除当前时间段内已失效会话？",
              description:
                "这会清理已经过期或已撤销的 Guest 会话记录，用于减轻后台巡检列表的噪音。",
              confirmText: "确认删除已失效会话",
              tone: "primary",
              onConfirm: async () => {
                await deleteInactiveAdminGuestSessionsByRange(range.startAt, range.endAt);
                await load();
              }
            })
          }
        >
          删除已失效会话
        </button>
      </div>

      {error ? <InlineError text={error} /> : null}

      {!loaded ? (
        <EmptyCard
          title="默认不自动显示会话列表"
          subtitle="先选时间段，再点击“查询会话列表”后才会访问数据库。"
        />
      ) : loading ? (
        <LoadingCard text="正在加载 Guest 会话..." />
      ) : items.length === 0 ? (
        <EmptyCard title="当前条件下没有会话" subtitle="可以扩大时间范围或切换状态。" />
      ) : (
        <div className="list-stack">
          {items.map((item) => (
            <article className="list-card" key={item.id}>
              <div className="list-card-main">
                <div>
                  <div className="title-row">
                    <h3>{item.friendName || item.guestNameHint || "未命名朋友"}</h3>
                    <StatusPill
                      text={item.status}
                      tone={
                        item.status === "ACTIVE"
                          ? "success"
                          : item.status === "REVOKED"
                            ? "danger"
                            : "muted"
                      }
                    />
                  </div>
                  <p className="muted-line">拥有者：{item.ownerUsername || item.ownerUserId}</p>
                  <p className="muted-line">项目 ID：{item.projectId}</p>
                  <p className="muted-line">邀请 slug：{item.publicSlug || "未绑定"}</p>
                </div>

                <div className="meta-chip-row">
                  <span className="meta-chip">创建 {formatDateTime(item.createdAt)}</span>
                  <span className="meta-chip">到期 {formatDateTime(item.expiresAt)}</span>
                  <span className="meta-chip">撤销 {formatDateTime(item.revokedAt)}</span>
                </div>
              </div>

              {item.status === "ACTIVE" ? (
                <button
                  className="danger-button"
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      title: "强制失效该 Guest 会话？",
                      description:
                        "撤销后，朋友当前的受限访问身份会立刻失效，需要重新通过邀请链接兑换。",
                      confirmText: "确认强制失效",
                      tone: "danger",
                      onConfirm: async () => {
                        await revokeAdminGuestSession(item.id);
                        setItems((current) =>
                          current.map((entry) =>
                            entry.id === item.id
                              ? {
                                  ...entry,
                                  status: "REVOKED",
                                  revokedAt: new Date().toISOString()
                                }
                              : entry
                          )
                        );
                      }
                    })
                  }
                >
                  强制失效
                </button>
              ) : null}
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog state={confirmState} onClose={() => setConfirmState(null)} />
    </section>
  );
}

function EditRowDialog(props: {
  state: EditState | null;
  onClose: () => void;
  onSaved: (row: AdminTableRow | null) => void;
}) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!props.state) {
      setDraft({});
      setError("");
      setSaving(false);
      return;
    }

    const editableColumns = props.state.table.columns.filter((column) => column.editable);
    setDraft(
      Object.fromEntries(
        editableColumns.map((column) => [
          column.name,
          normalizeDraftValue(props.state?.row[column.name], column.type)
        ])
      )
    );
    setError("");
  }, [props.state]);

  if (!props.state) {
    return null;
  }

  const state = props.state;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const rowId = String(state.row[state.table.primaryKey] ?? "");
      const values = Object.fromEntries(
        Object.entries(draft).map(([key, value]) => [key, value])
      );
      const row = await updateAdminTableRow(state.table.name, rowId, values);
      props.onSaved(row);
      props.onClose();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "保存修改失败。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <div>
            <p className="admin-eyebrow">编辑记录</p>
            <h3>{state.table.label}</h3>
          </div>
          <button className="modal-close" type="button" onClick={props.onClose}>
            关闭
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="modal-form-grid">
            {state.table.columns
              .filter((column) => column.editable)
              .map((column) => (
                <label className="field-group" key={column.name}>
                  <span>{column.label}</span>
                  {column.type === "longtext" ? (
                    <textarea
                      className="field-input field-textarea"
                      value={draft[column.name] ?? ""}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          [column.name]: event.target.value
                        }))
                      }
                    />
                  ) : column.type === "boolean" ? (
                    <select
                      className="field-input field-select"
                      value={draft[column.name] ?? "0"}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          [column.name]: event.target.value
                        }))
                      }
                    >
                      <option value="1">是</option>
                      <option value="0">否</option>
                    </select>
                  ) : (
                    <input
                      className="field-input"
                      type={column.type === "date" ? "date" : column.type === "number" ? "number" : "text"}
                      value={draft[column.name] ?? ""}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          [column.name]: event.target.value
                        }))
                      }
                    />
                  )}
                  <small className="field-help">{column.description}</small>
                </label>
              ))}
          </div>

          {error ? <InlineError text={error} /> : null}

          <div className="modal-actions">
            <button className="ghost-button" type="button" onClick={props.onClose}>
              取消
            </button>
            <button className="primary-button" type="submit" disabled={saving}>
              {saving ? "保存中..." : "确认修改"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ConfirmDialog(props: {
  state: ConfirmState | null;
  onClose: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!props.state) {
      setSubmitting(false);
      setError("");
    }
  }, [props.state]);

  if (!props.state) {
    return null;
  }

  async function handleConfirm() {
    setSubmitting(true);
    setError("");

    try {
      await props.state?.onConfirm();
      props.onClose();
    } catch (confirmError) {
      setError(confirmError instanceof Error ? confirmError.message : "操作失败。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <p className="admin-eyebrow">确认操作</p>
            <h3>{props.state.title}</h3>
          </div>
          <button className="modal-close" type="button" onClick={props.onClose}>
            关闭
          </button>
        </div>

        <p className="muted-paragraph">{props.state.description}</p>
        {error ? <InlineError text={error} /> : null}

        <div className="modal-actions">
          <button className="ghost-button" type="button" onClick={props.onClose} disabled={submitting}>
            取消
          </button>
          <button
            className={props.state.tone === "danger" ? "danger-button" : "primary-button"}
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
          >
            {submitting ? "处理中..." : props.state.confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusPill(props: { text: string; tone: "primary" | "success" | "danger" | "muted" }) {
  return <span className={`status-pill status-pill-${props.tone}`}>{props.text}</span>;
}

function InfoTable(props: { rows: Array<[string, string]> }) {
  return (
    <div className="info-table">
      {props.rows.map(([label, value]) => (
        <div className="info-row" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

function SectionHeading(props: { title: string; subtitle: string }) {
  return (
    <div className="section-heading">
      <h2>{props.title}</h2>
      <p>{props.subtitle}</p>
    </div>
  );
}

function InlineError(props: { text: string }) {
  return <p className="inline-error">{props.text}</p>;
}

function InlineSuccess(props: { text: string }) {
  return <p className="inline-success">{props.text}</p>;
}

function LoadingCard(props: { text: string; compact?: boolean }) {
  return <div className={`panel-card loading-card${props.compact ? " is-compact" : ""}`}>{props.text}</div>;
}

function EmptyCard(props: { title: string; subtitle: string }) {
  return (
    <div className="panel-card empty-card">
      <h3>{props.title}</h3>
      <p>{props.subtitle}</p>
    </div>
  );
}

function LoadingScreen(props: { title: string; subtitle: string }) {
  return (
    <div className="admin-auth-screen">
      <main className="admin-auth-card admin-loading-card">
        <div className="loading-spinner" />
        <h1 className="admin-title">{props.title}</h1>
        <p className="admin-subtitle">{props.subtitle}</p>
      </main>
    </div>
  );
}

function createDefaultRange(days: number): RangeState {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - days);

  return {
    startAt: formatDateForInput(start),
    endAt: formatDateForInput(end)
  };
}

function formatDateForInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateTime(value: unknown) {
  if (!value) {
    return "未知";
  }

  const date = new Date(String(value));

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes()
  ).padStart(2, "0")}`;
}

function formatElapsedSince(value: unknown) {
  if (!value) {
    return "从未访问";
  }

  const date = new Date(String(value));

  if (Number.isNaN(date.getTime())) {
    return "未知";
  }

  const elapsedMilliseconds = Date.now() - date.getTime();

  if (elapsedMilliseconds < 0) {
    return "刚刚";
  }

  const elapsedMinutes = Math.floor(elapsedMilliseconds / (60 * 1000));

  if (elapsedMinutes < 1) {
    return "刚刚";
  }

  if (elapsedMinutes < 60) {
    return `${elapsedMinutes} 分钟`;
  }

  const elapsedHours = Math.floor(elapsedMinutes / 60);

  if (elapsedHours < 24) {
    return `${elapsedHours} 小时`;
  }

  const elapsedDays = Math.floor(elapsedHours / 24);

  if (elapsedDays < 30) {
    return `${elapsedDays} 天`;
  }

  const elapsedMonths = Math.floor(elapsedDays / 30);

  if (elapsedMonths < 12) {
    return `${elapsedMonths} 个月`;
  }

  return `${Math.floor(elapsedMonths / 12)} 年`;
}

function formatBytes(value: string | number | null) {
  if (value === null || value === undefined || value === "") {
    return "未知";
  }

  const bytes = Number(value);

  if (!Number.isFinite(bytes)) {
    return String(value);
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderUnknownValue(value: unknown) {
  if (value === null || value === undefined || value === "") {
    return "空";
  }

  if (typeof value === "boolean") {
    return value ? "是" : "否";
  }

  if (typeof value === "number") {
    return String(value);
  }

  const stringValue = String(value);

  if (stringValue.includes("T") || stringValue.includes(":")) {
    const maybeDate = new Date(stringValue);
    if (!Number.isNaN(maybeDate.getTime())) {
      return formatDateTime(stringValue);
    }
  }

  return stringValue;
}

function normalizeDraftValue(
  value: unknown,
  type: "text" | "longtext" | "number" | "boolean" | "date" | "datetime"
) {
  if (value === null || value === undefined) {
    return type === "boolean" ? "0" : "";
  }

  if (type === "date") {
    return String(value).slice(0, 10);
  }

  if (type === "datetime") {
    const date = new Date(String(value));

    if (!Number.isNaN(date.getTime())) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      const hours = String(date.getHours()).padStart(2, "0");
      const minutes = String(date.getMinutes()).padStart(2, "0");
      return `${year}-${month}-${day} ${hours}:${minutes}`;
    }
  }

  return String(value);
}
