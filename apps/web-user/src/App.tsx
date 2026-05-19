import {
  ChangeEvent,
  FormEvent,
  TouchEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties
} from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams
} from "react-router-dom";
import {
  clearGuestSession,
  clearSession,
  createProjectInvite,
  createProject,
  deleteProjectGalleryItem,
  deleteProject,
  fetchGuestProject,
  fetchCurrentUser,
  getCurrentInvite,
  getGuestSession,
  getInvitePreview,
  fetchMyProfile,
  getProject,
  getSession,
  listProjects,
  listProjectGallery,
  listProjectMessages,
  loginWithImpersonationToken,
  loginWithPassword,
  loginWithPhone,
  redeemGuestInvite,
  registerUser,
  sendVerificationCode,
  saveMyProfile,
  saveGuestProject,
  sendProjectMessage,
  revokeProjectInvite,
  updateProject,
  uploadImage,
  uploadProjectGalleryImage,
  type AuthRole,
  type AuthUser,
  type FriendProject,
  type GuestProjectResponse,
  type InvitePreviewResponse,
  type InviteStatus,
  type ProjectDetail,
  type ProjectGalleryItem,
  type ProjectMessage,
  type UserProfile
} from "./auth-client";
import { copyText } from "./clipboard";

type LoginMode = "password" | "phone";
type AuthTab = "login" | "register";
type ToastType = "success" | "error";

interface RegisterFormState {
  username: string;
  password: string;
  confirmPassword: string;
  phone: string;
  verificationCode: string;
  inviteCode: string;
}

interface PasswordLoginState {
  username: string;
  password: string;
}

interface PhoneLoginState {
  phone: string;
  verificationCode: string;
}

interface ProfileFormState {
  realName: string;
  username: string;
  phone: string;
  gender: string;
  birthday: string;
  avatarAssetId: string | null;
  avatarUrl: string | null;
}

interface ProjectFormState {
  friendName: string;
  friendGender: string;
  ownerMessage: string;
  coverAssetId: string | null;
  coverUrl: string | null;
}

interface InviteFormState {
  customCode: string;
  expiryOption: string;
}

interface GuestDetailFormState {
  birthday: string;
  qq: string;
  phone: string;
  wechat: string;
  friendMessage: string;
}

interface ToastState {
  type: ToastType;
  message: string;
}

interface FancySelectOption {
  value: string;
  label: string;
}

const text = {
  title: "\u64b7\u5fc6",
  quote: "\u613f\u541b\u591a\u91c7\u64b7\uff0c\u6b64\u7269\u6700\u76f8\u601d",
  login: "\u767b\u5f55",
  register: "\u6ce8\u518c",
  username: "\u7528\u6237\u540d",
  password: "\u5bc6\u7801",
  confirmPassword: "\u786e\u8ba4\u5bc6\u7801",
  phone: "\u624b\u673a\u53f7",
  verificationCode: "\u9a8c\u8bc1\u7801",
  inviteCode: "\u9080\u8bf7\u7801",
  inputUsername: "\u8bf7\u8f93\u5165\u7528\u6237\u540d",
  setupUsername: "\u8bf7\u8bbe\u7f6e\u7528\u6237\u540d",
  inputPassword: "\u8bf7\u8f93\u5165\u5bc6\u7801",
  setupPassword: "\u8bf7\u8bbe\u7f6e\u5bc6\u7801",
  inputConfirmPassword: "\u8bf7\u518d\u6b21\u8f93\u5165\u5bc6\u7801",
  inputPhone: "\u8bf7\u8f93\u5165\u624b\u673a\u53f7",
  inputCode: "\u8bf7\u8f93\u5165\u9a8c\u8bc1\u7801",
  inputInviteCode: "\u9009\u586b\uff0c\u8bf7\u63d0\u4f9b\u9080\u8bf7\u7801",
  phoneLogin: "\u624b\u673a\u53f7\u767b\u5f55",
  passwordLogin: "\u5bc6\u7801\u767b\u5f55",
  noAccount: "\u6ca1\u6709\u8d26\u53f7\uff1f\u53bb\u6ce8\u518c",
  sendCode: "\u53d1\u9001\u9a8c\u8bc1\u7801",
  sendingCode: "\u53d1\u9001\u4e2d...",
  resendCodeIn: "{seconds}s \u540e\u91cd\u53d1",
  loginPending: "\u767b\u5f55\u4e2d...",
  registerPending: "\u6ce8\u518c\u4e2d...",
  loginSuccess:
    "\u6ce8\u518c\u6210\u529f\uff0c\u8bf7\u4f7f\u7528\u8d26\u53f7\u5bc6\u7801\u767b\u5f55\u3002",
  adminLoginSuccess:
    "\u6ce8\u518c\u6210\u529f\uff0c\u5df2\u8bc6\u522b\u4e3a\u7ba1\u7406\u5458\u8eab\u4efd\u3002\u8bf7\u4f7f\u7528\u8d26\u53f7\u5bc6\u7801\u767b\u5f55\u3002",
  passwordRuleLength: "\u5bc6\u7801\u4e0d\u5f97\u4f4e\u4e8e 6 \u4f4d",
  passwordRuleMatch: "\u524d\u540e\u4e24\u6b21\u8f93\u5165\u7684\u5bc6\u7801\u9700\u4fdd\u6301\u4e00\u81f4",
  genericError: "\u64cd\u4f5c\u5931\u8d25\uff0c\u8bf7\u7a0d\u540e\u518d\u8bd5\u3002",
  catchMemory: "CatchMemory",
  logout: "\u9000\u51fa",
  loading: "\u6b63\u5728\u8f7d\u5165...",
  backHome: "\u8fd4\u56de\u4e3b\u9875",
  cancel: "\u53d6\u6d88",
  edit: "\u7f16\u8f91",
  cancelEdit: "\u53d6\u6d88\u7f16\u8f91",
  delete: "\u5220\u9664",
  save: "\u786e\u8ba4\u4fdd\u5b58",
  saving: "\u4fdd\u5b58\u4e2d...",
  profileSetupTitle: "\u5148\u8ba9\u8bb0\u5fc6\u8ba4\u8bc6\u4f60",
  profileSetupLead:
    "\u5b8c\u5584\u59d3\u540d\u548c\u5934\u50cf\u540e\uff0c\u4f60\u7684\u670b\u53cb\u5361\u7247\u624d\u4f1a\u6709\u6e29\u5ea6\u3002",
  profileViewTitle: "\u6211\u7684\u8d44\u6599",
  profileViewLead:
    "\u8fd9\u91cc\u4fdd\u5b58\u4f60\u5728\u64b7\u5fc6\u4e2d\u5c55\u793a\u7ed9\u670b\u53cb\u7684\u57fa\u672c\u4fe1\u606f\u3002",
  realName: "\u771f\u5b9e\u59d3\u540d",
  age: "\u5e74\u9f84",
  ageUnknown: "\u672a\u77e5",
  inputRealName: "\u8bf7\u8f93\u5165\u771f\u5b9e\u59d3\u540d",
  gender: "\u6027\u522b",
  birthday: "\u751f\u65e5",
  dateManual: "\u624b\u52a8\u8f93\u5165\uff08YYYY-MM-DD\uff09",
  birthdayPlaceholder: "\u9009\u62e9\u6216\u8f93\u5165\u751f\u65e5\uff1aYYYY-MM-DD",
  openCalendar: "\u6253\u5f00\u65e5\u5386",
  calendarToday: "\u4eca\u5929",
  calendarClear: "\u6e05\u7a7a",
  previousYear: "\u4e0a\u4e00\u5e74",
  nextYear: "\u4e0b\u4e00\u5e74",
  previousMonth: "\u4e0a\u4e00\u6708",
  nextMonth: "\u4e0b\u4e00\u6708",
  avatarUpload: "\u70b9\u51fb\u4e0a\u4f20\u5934\u50cf",
  avatarChange: "\u66f4\u6362\u5934\u50cf",
  profileSaved: "\u8d44\u6599\u5df2\u4fdd\u5b58\u3002",
  realNameRequired: "\u8bf7\u5148\u586b\u5199\u771f\u5b9e\u59d3\u540d\u3002",
  genderUnknown: "\u4fdd\u5bc6",
  genderMale: "\u7537",
  genderFemale: "\u5973",
  genderOther: "\u5176\u4ed6",
  homeTitle: "\u4eca\u65e5\u91c7\u64b7",
  searchPlaceholder: "\u641c\u7d22\u670b\u53cb\u59d3\u540d",
  sortUpdated: "\u6700\u8fd1\u66f4\u65b0",
  sortCreated: "\u521b\u5efa\u65f6\u95f4",
  sortName: "\u59d3\u540d A-Z",
  sortManual: "\u624b\u52a8\u6392\u5e8f",
  harvest: "\u91c7\u64b7",
  addMemory: "\u65b0\u589e\u670b\u53cb\u8bb0\u5fc6",
  emptyTitle: "\u8fd8\u6ca1\u6709\u91c7\u64b7\u4e0b\u7b2c\u4e00\u4efd\u8bb0\u5fc6",
  emptyLead:
    "\u70b9\u51fb\u4e0a\u65b9\u7684\u300c\u91c7\u64b7\u300d\uff0c\u5148\u4e0a\u4f20\u4e00\u5f20\u56fe\u7247\uff0c\u5199\u4e0b\u4f60\u60f3\u5bf9\u670b\u53cb\u8bf4\u7684\u8bdd\u3002",
  collapseHeader: "\u6536\u8d77\u9876\u680f",
  showHeader: "\u663e\u793a\u9876\u680f",
  refreshed: "\u5df2\u5237\u65b0\u5f53\u524d\u9875\u9762\u3002",
  pullRefresh: "\u7ee7\u7eed\u4e0b\u62c9\u5373\u53ef\u5237\u65b0",
  releaseRefresh: "\u677e\u624b\u5237\u65b0",
  projectNewTitle: "\u91c7\u64b7\u4e00\u4efd\u65b0\u8bb0\u5fc6",
  projectEditTitle: "\u7f16\u8f91\u670b\u53cb\u8bb0\u5fc6",
  friendName: "\u670b\u53cb\u59d3\u540d",
  inputFriendName: "\u8bf7\u8f93\u5165\u670b\u53cb\u59d3\u540d",
  ownerMessage: "\u6211\u7ed9\u670b\u53cb\u7684\u5bc4\u8bed",
  ownerMessageCardTitle: "\u7ed9 TA \u7684\u5bc4\u8bed",
  createdAtLabel: "\u521b\u5efa\u65f6\u95f4\uff1a",
  expireAtLabel: "\u5230\u671f\u65f6\u95f4\uff1a",
  inputOwnerMessage: "\u5199\u4e00\u4efd\u7ed9\u670b\u53cb\u7684\u5bc4\u8bed",
  coverUpload: "\u4e0a\u4f20\u56fe\u7247",
  projectSaved: "\u670b\u53cb\u8bb0\u5fc6\u5df2\u4fdd\u5b58\u3002",
  projectPrepared: "\u57fa\u7840\u4fe1\u606f\u5df2\u4fdd\u5b58\uff0c\u8bf7\u7ee7\u7eed\u751f\u6210\u9080\u8bf7\u94fe\u63a5\u3002",
  projectDeleted: "\u5df2\u5220\u9664\u8be5\u9879\u76ee\u3002",
  deleteConfirm: "\u786e\u8ba4\u5220\u9664\u8fd9\u4efd\u8bb0\u5fc6\u5417\uff1f",
  deleteDialogTitle: "\u5220\u9664\u8fd9\u4efd\u8bb0\u5fc6\uff1f",
  deleteDialogLead:
    "\u5220\u9664\u540e\uff0c\u5bf9\u5e94\u7684\u9080\u8bf7\u548c\u7559\u8a00\u4e5f\u4f1a\u4ece\u5217\u8868\u4e2d\u79fb\u9664\u3002",
  deleteDialogConfirm: "\u786e\u8ba4\u5220\u9664",
  imageProcessingFailed: "\u56fe\u7247\u5904\u7406\u5931\u8d25\uff0c\u8bf7\u66f4\u6362\u4e00\u5f20\u56fe\u7247\u518d\u8bd5\u3002",
  detailPlaceholder:
    "\u8be6\u60c5\u9875\u4e0b\u4e00\u6b65\u4f1a\u63a5\u5165\u670b\u53cb\u8865\u5145\u4fe1\u606f\u548c\u6084\u6084\u8bdd\u3002",
  downloadImage: "\u4e0b\u8f7d\u56fe\u7247",
  noImage: "\u6682\u65e0\u56fe\u7247",
  returnDetail: "\u8fd4\u56de\u8be6\u60c5",
  exitAndLogout: "\u9000\u51fa\u767b\u5f55",
  generateInviteLink: "\u751f\u6210\u9080\u8bf7\u94fe\u63a5",
  inviteSetupTitle: "\u914d\u7f6e\u4e13\u5c5e\u9080\u8bf7",
  inviteSetupLead:
    "\u8bbe\u7f6e\u4e13\u5c5e\u7801\u548c\u65f6\u6548\u540e\uff0c\u5c31\u53ef\u628a\u8fd9\u4efd\u8bb0\u5fc6\u53d1\u7ed9\u90a3\u4f4d\u670b\u53cb\u3002",
  inviteCustomCode: "\u4e13\u5c5e\u7801",
  inviteCustomCodePlaceholder: "\u4e0d\u586b\u5219\u7cfb\u7edf\u968f\u673a\u751f\u6210",
  inviteExpiry: "\u6709\u6548\u671f",
  inviteGenerate: "\u786e\u8ba4\u751f\u6210",
  inviteGenerating: "\u751f\u6210\u4e2d...",
  inviteGenerated: "\u9080\u8bf7\u94fe\u63a5\u5df2\u751f\u6210\u3002",
  inviteCopied: "\u9080\u8bf7\u94fe\u63a5\u5df2\u590d\u5236\u3002",
  inviteRevoked: "\u5f53\u524d\u9080\u8bf7\u5df2\u64a4\u9500\u3002",
  inviteMissing: "\u672a\u751f\u6210\u9080\u8bf7",
  inviteCurrent: "\u5f53\u524d\u9080\u8bf7",
  inviteCopy: "\u590d\u5236\u94fe\u63a5",
  inviteRecreate: "\u91cd\u65b0\u751f\u6210",
  inviteRevoke: "\u64a4\u9500\u9080\u8bf7",
  inviteStatus: "\u72b6\u6001",
  inviteActive: "\u751f\u6548\u4e2d",
  inviteExpired: "\u5df2\u8fc7\u671f",
  inviteRevokedStatus: "\u5df2\u64a4\u9500",
  inviteAccessCount: "\u8bbf\u95ee\u6b21\u6570",
  inviteLastAccess: "\u6700\u8fd1\u8bbf\u95ee",
  inviteNoRecord: "\u8fd8\u6ca1\u6709\u751f\u6210\u9080\u8bf7\u94fe\u63a5\u3002",
  inviteLinkReady: "\u9080\u8bf7\u94fe\u63a5\u5df2\u5907\u597d",
  inviteOpenTitle: "\u670b\u53cb\u9080\u8bf7",
  inviteOpenLead:
    "\u6821\u9a8c\u4e13\u5c5e\u7801\u540e\uff0c\u5c31\u53ef\u4ee5\u76f4\u63a5\u5b8c\u5584\u4f60\u4eec\u8fd9\u4efd\u8bb0\u5fc6\u3002",
  redeemCode: "\u8f93\u5165\u4e13\u5c5e\u7801",
  redeemInvite: "\u8fdb\u5165\u586b\u5199",
  redeeming: "\u9a8c\u8bc1\u4e2d...",
  friendFillTitle: "\u8fd9\u4efd\u8bb0\u5fc6\uff0c\u8bf7\u4f60\u7ee7\u7eed\u8865\u5b8c",
  friendFillLead:
    "\u4f60\u53ef\u4ee5\u5728\u8fd9\u91cc\u8865\u5145\u751f\u65e5\u3001\u8054\u7cfb\u65b9\u5f0f\u548c\u60f3\u5bf9 TA \u8bf4\u7684\u6084\u6084\u8bdd\u3002",
  friendQQ: "QQ",
  friendWechat: "\u5fae\u4fe1",
  friendMessage: "\u6211\u7ed9\u4f60\u7684\u5bc4\u8bed",
  inputQQ: "\u8bf7\u8f93\u5165 QQ \u53f7",
  inputWechat: "\u8bf7\u8f93\u5165\u5fae\u4fe1\u53f7",
  inputFriendMessage: "\u5199\u4e0b\u4f60\u60f3\u56de\u7ed9\u5bf9\u65b9\u7684\u8bdd",
  saveDraft: "\u4fdd\u5b58\u586b\u5199",
  finishDetail: "\u5b8c\u6210\u586b\u5199",
  reopenDetailEdit: "\u91cd\u65b0\u7f16\u8f91",
  friendDetailsSaved: "\u670b\u53cb\u4fe1\u606f\u5df2\u4fdd\u5b58\u3002",
  friendDetailsCompleted: "\u5df2\u5b8c\u6210\u8fd9\u4efd\u8bb0\u5fc6\u7684\u586b\u5199\u3002",
  ownerViewDetail: "\u8fd9\u662f\u670b\u53cb\u8865\u5145\u7684\u4fe1\u606f\u3002",
  detailLocked:
    "\u5df2\u7ecf\u5b8c\u6210\u586b\u5199\uff0c\u5f53\u524d\u5185\u5bb9\u5df2\u9501\u5b9a\u4e3a\u67e5\u770b\u72b6\u6001\u3002",
  friendPending: "\u597d\u53cb\u8fd8\u6ca1\u6709\u586b\u5199\u8fd9\u90e8\u5206\u5185\u5bb9\u3002",
  inviteManage: "\u9080\u8bf7\u8bbe\u7f6e",
  whisperTitle: "\u6084\u6084\u8bdd",
  whisperPlaceholder: "\u5728\u8fd9\u91cc\u7559\u4e0b\u53ea\u5c5e\u4e8e\u4f60\u4eec\u7684\u53e5\u5b50...",
  whisperSend: "\u53d1\u9001",
  whisperEmpty: "\u8fd8\u6ca1\u6709\u6084\u6084\u8bdd\uff0c\u53ef\u4ee5\u4ece\u7b2c\u4e00\u53e5\u5f00\u59cb\u3002",
  redBeanTitle: "\u7ea2\u8c46",
  redBeanSubtitle: "\u613f\u541b\u591a\u91c7\u64b7",
  redBeanLead:
    "\u628a\u8fd9\u4efd\u8bb0\u5fc6\u91cc\u7684\u56fe\u7247\u6536\u8fdb\u56fe\u96c6\uff0c\u4f60\u548c\u670b\u53cb\u90fd\u53ef\u4ee5\u7ee7\u7eed\u8865\u5145\u3002",
  redBeanOpen: "\u8fdb\u5165\u56fe\u96c6",
  redBeanUpload: "\u4e0a\u4f20\u56fe\u7247",
  redBeanEdit: "\u7f16\u8f91\u56fe\u96c6",
  redBeanDoneEdit: "\u5b8c\u6210\u7f16\u8f91",
  redBeanEmpty: "\u8fd8\u6ca1\u6709\u6536\u8fdb\u7ea2\u8c46\uff0c\u4ece\u7b2c\u4e00\u5f20\u56fe\u7247\u5f00\u59cb\u5427\u3002",
  redBeanDeleteTitle: "\u5220\u9664\u8fd9\u5f20\u7ea2\u8c46\uff1f",
  redBeanDeleteLead: "\u5220\u9664\u540e\uff0c\u8fd9\u5f20\u56fe\u7247\u4f1a\u4ece\u7ea2\u8c46\u56fe\u96c6\u548c OSS \u4e2d\u4e00\u8d77\u79fb\u9664\u3002",
  redBeanDeleteConfirm: "\u786e\u8ba4\u5220\u9664",
  redBeanUploadSuccess: "\u65b0\u7684\u7ea2\u8c46\u5df2\u6536\u8fdb\u56fe\u96c6\u3002",
  redBeanDeleteSuccess: "\u8fd9\u9897\u7ea2\u8c46\u5df2\u79fb\u51fa\u56fe\u96c6\u3002",
  redBeanLimitReached:
    "\u7ea2\u8c46\u56fe\u96c6\u5df2\u8fbe\u4e0a\u9650\uff0c\u6682\u65f6\u4e0d\u80fd\u518d\u4e0a\u4f20\u4e86\u3002",
  browseImage: "\u6d4f\u89c8",
  browseClose: "\u5173\u95ed\u9884\u89c8",
  sectionFriendDetails: "\u670b\u53cb\u8865\u5145\u8d44\u6599",
  sectionOwnerMessage: "\u6211\u7559\u7ed9\u4f60\u7684\u5bc4\u8bed",
  sectionInvitePreview: "\u9080\u8bf7\u72b6\u6001",
  responseCompleted: "\u5df2\u5b8c\u6210",
  responsePending: "\u5f85\u586b\u5199",
  openInviteLink: "\u6253\u5f00\u9080\u8bf7\u9875",
  fieldOptional: "\u9009\u586b",
  sevenDays: "7 \u5929",
  thirtyDays: "30 \u5929",
  ninetyDays: "90 \u5929",
  oneYear: "1 \u5e74",
  threeYears: "3 \u5e74",
  fiveYears: "5 \u5e74",
  copyFailed: "\u590d\u5236\u5931\u8d25\uff0c\u8bf7\u624b\u52a8\u62f7\u8d1d\u94fe\u63a5\u3002"
} as const;

const emptyRegisterForm: RegisterFormState = {
  username: "",
  password: "",
  confirmPassword: "",
  phone: "",
  verificationCode: "",
  inviteCode: ""
};

const emptyPasswordLogin: PasswordLoginState = {
  username: "",
  password: ""
};

const emptyPhoneLogin: PhoneLoginState = {
  phone: "",
  verificationCode: ""
};

const emptyProfileForm: ProfileFormState = {
  realName: "",
  username: "",
  phone: "",
  gender: "",
  birthday: "",
  avatarAssetId: null,
  avatarUrl: null
};

const emptyProjectForm: ProjectFormState = {
  friendName: "",
  friendGender: "",
  ownerMessage: "",
  coverAssetId: null,
  coverUrl: null
};

const defaultInviteForm: InviteFormState = {
  customCode: "",
  expiryOption: "30d"
};

const emptyGuestDetailForm: GuestDetailFormState = {
  birthday: "",
  qq: "",
  phone: "",
  wechat: "",
  friendMessage: ""
};

const genderOptions: FancySelectOption[] = [
  { value: "", label: text.genderUnknown },
  { value: "MALE", label: text.genderMale },
  { value: "FEMALE", label: text.genderFemale },
  { value: "OTHER", label: text.genderOther }
];

const sortOptions: FancySelectOption[] = [
  { value: "updated", label: text.sortUpdated },
  { value: "created", label: text.sortCreated },
  { value: "name", label: text.sortName },
  { value: "manual", label: text.sortManual }
];

const inviteExpiryOptions: FancySelectOption[] = [
  { value: "7d", label: text.sevenDays },
  { value: "30d", label: text.thirtyDays },
  { value: "90d", label: text.ninetyDays },
  { value: "1y", label: text.oneYear },
  { value: "3y", label: text.threeYears },
  { value: "5y", label: text.fiveYears }
];

function buildSendCodeLabel(remainingSeconds: number, sending: boolean) {
  if (sending) {
    return text.sendingCode;
  }

  if (remainingSeconds > 0) {
    return text.resendCodeIn.replace("{seconds}", String(remainingSeconds));
  }

  return text.sendCode;
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/auth/impersonate" element={<ImpersonationEntryPage />} />
      <Route path="/auth/*" element={<AuthLayout />} />
      <Route path="/profile/setup" element={<ProfilePage mode="setup" />} />
      <Route path="/profile/edit" element={<ProfilePage mode="view" />} />
      <Route path="/home" element={<HomePage />} />
      <Route path="/projects/new" element={<ProjectFormPage mode="new" />} />
      <Route path="/projects/:projectId/edit" element={<ProjectFormPage mode="edit" />} />
      <Route path="/projects/:projectId/invite" element={<InviteSettingsPage />} />
      <Route path="/projects/:projectId/redbean" element={<ProjectGalleryPage mode="owner" />} />
      <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
      <Route path="/invite/:publicSlug/redbean" element={<ProjectGalleryPage mode="guest" />} />
      <Route path="/invite/:publicSlug" element={<GuestInvitePage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function RootRedirect() {
  return getSession() ? <Navigate to="/home" replace /> : <Navigate to="/auth/login" replace />;
}

function ImpersonationEntryPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const token = new URLSearchParams(location.search).get("token") ?? "";

    if (!token.trim()) {
      setError("缺少代入登录令牌。");
      return;
    }

    async function exchange() {
      try {
        await loginWithImpersonationToken(token);

        if (!cancelled) {
          navigate("/home", { replace: true });
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(extractMessage(requestError));
        }
      }
    }

    void exchange();

    return () => {
      cancelled = true;
    };
  }, [location.search, navigate]);

  if (!error) {
    return <LoadingScreen />;
  }

  return (
    <main className="page-shell">
      <div className="scene-frame scene-frame-page scene-frame-centered">
        <section className="list-status">{error}</section>
      </div>
    </main>
  );
}

function AuthLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const refresh = usePullToRefresh(reloadCurrentPage);
  const [loginMode, setLoginMode] = useState<LoginMode>("password");
  const [registerForm, setRegisterForm] =
    useState<RegisterFormState>(emptyRegisterForm);
  const [passwordLoginForm, setPasswordLoginForm] =
    useState<PasswordLoginState>(emptyPasswordLogin);
  const [phoneLoginForm, setPhoneLoginForm] =
    useState<PhoneLoginState>(emptyPhoneLogin);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sendingLoginCode, setSendingLoginCode] = useState(false);
  const [sendingRegisterCode, setSendingRegisterCode] = useState(false);
  const [loginCodeCooldown, setLoginCodeCooldown] = useState(0);
  const [registerCodeCooldown, setRegisterCodeCooldown] = useState(0);

  const tab: AuthTab = location.pathname.includes("/register") ? "register" : "login";
  const passwordTooShort =
    registerForm.password.length > 0 && registerForm.password.length < 6;
  const passwordMismatch =
    registerForm.confirmPassword.length > 0 &&
    registerForm.password !== registerForm.confirmPassword;
  const hasRegisterValidationError = passwordTooShort || passwordMismatch;

  useEffect(() => {
    if (getSession()) {
      navigate("/home", { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    if (loginCodeCooldown <= 0 && registerCodeCooldown <= 0) {
      return;
    }

    const timer = window.setInterval(() => {
      setLoginCodeCooldown((current) => (current > 0 ? current - 1 : 0));
      setRegisterCodeCooldown((current) => (current > 0 ? current - 1 : 0));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [loginCodeCooldown, registerCodeCooldown]);

  function switchTab(nextTab: AuthTab) {
    setNotice(null);
    setError(null);
    navigate(nextTab === "login" ? "/auth/login" : "/auth/register");
  }

  async function requestVerificationCode(scene: "LOGIN" | "REGISTER") {
    const phone =
      scene === "LOGIN" ? phoneLoginForm.phone.trim() : registerForm.phone.trim();

    setNotice(null);
    setError(null);

    if (!/^\d{11}$/.test(phone)) {
      setError("请输入 11 位手机号后再发送验证码。");
      return;
    }

    if (scene === "LOGIN") {
      setSendingLoginCode(true);
    } else {
      setSendingRegisterCode(true);
    }

    try {
      const response = await sendVerificationCode({
        phone,
        scene
      });

      setNotice(response.message);

      if (scene === "LOGIN") {
        setLoginCodeCooldown(response.retryAfterSeconds);
      } else {
        setRegisterCodeCooldown(response.retryAfterSeconds);
      }
    } catch (requestError) {
      setError(extractMessage(requestError));
    } finally {
      if (scene === "LOGIN") {
        setSendingLoginCode(false);
      } else {
        setSendingRegisterCode(false);
      }
    }
  }

  async function submitPasswordLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setError(null);
    setSubmitting(true);

    try {
      await loginWithPassword({
        username: passwordLoginForm.username.trim(),
        password: passwordLoginForm.password
      });
      navigate("/home", { replace: true });
    } catch (requestError) {
      setError(extractMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitPhoneLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setError(null);
    setSubmitting(true);

    try {
      await loginWithPhone({
        phone: phoneLoginForm.phone.trim(),
        verificationCode: phoneLoginForm.verificationCode.trim()
      });
      navigate("/home", { replace: true });
    } catch (requestError) {
      setError(extractMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setError(null);
    setSubmitting(true);

    try {
      const response = await registerUser({
        username: registerForm.username.trim(),
        password: registerForm.password,
        confirmPassword: registerForm.confirmPassword,
        phone: registerForm.phone.trim(),
        verificationCode: registerForm.verificationCode.trim(),
        inviteCode: registerForm.inviteCode.trim()
      });

      const role: AuthRole = response.user.role;

      setPasswordLoginForm({
        username: registerForm.username.trim(),
        password: registerForm.password
      });
      setRegisterForm(emptyRegisterForm);
      setLoginMode("password");
      setNotice(role === "admin" ? text.adminLoginSuccess : text.loginSuccess);
      navigate("/auth/login", { replace: true });
    } catch (requestError) {
      setError(extractMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-scene" {...refresh.handlers}>
      <PullRefreshIndicator pullDistance={refresh.pullDistance} refreshing={refresh.refreshing} />
      <div className="background-grid" />
      <div className="scene-frame scene-frame-auth">
        <section className="auth-card">
          <header className="brand-header">
            <p className="brand-kicker">{text.catchMemory}</p>
            <h1>{text.title}</h1>
            <p className="brand-quote">{text.quote}</p>
          </header>

          <nav className="auth-tabs" aria-label="auth tabs">
            <button
              className={tab === "login" ? "auth-tab active" : "auth-tab"}
              onClick={() => switchTab("login")}
              type="button"
            >
              {text.login}
            </button>
            <button
              className={tab === "register" ? "auth-tab active" : "auth-tab"}
              onClick={() => switchTab("register")}
              type="button"
            >
              {text.register}
            </button>
          </nav>

          {notice ? <div className="feedback success">{notice}</div> : null}
          {error ? <div className="feedback error">{error}</div> : null}

          {tab === "login" ? (
            <LoginPanel
              loginMode={loginMode}
              onChangeMode={setLoginMode}
              onGoRegister={() => switchTab("register")}
              passwordForm={passwordLoginForm}
              phoneForm={phoneLoginForm}
              setPasswordForm={setPasswordLoginForm}
              setPhoneForm={setPhoneLoginForm}
              onSubmitPassword={submitPasswordLogin}
              onSubmitPhone={submitPhoneLogin}
              submitting={submitting}
              onSendCode={() => requestVerificationCode("LOGIN")}
              sendingCode={sendingLoginCode}
              sendCodeCooldown={loginCodeCooldown}
            />
          ) : (
            <RegisterPanel
              form={registerForm}
              setForm={setRegisterForm}
              onSubmit={submitRegister}
              submitting={submitting}
              passwordTooShort={passwordTooShort}
              passwordMismatch={passwordMismatch}
              hasRegisterValidationError={hasRegisterValidationError}
              onSendCode={() => requestVerificationCode("REGISTER")}
              sendingCode={sendingRegisterCode}
              sendCodeCooldown={registerCodeCooldown}
            />
          )}
        </section>
      </div>
    </main>
  );
}

interface LoginPanelProps {
  loginMode: LoginMode;
  onChangeMode: (mode: LoginMode) => void;
  onGoRegister: () => void;
  passwordForm: PasswordLoginState;
  phoneForm: PhoneLoginState;
  setPasswordForm: (state: PasswordLoginState) => void;
  setPhoneForm: (state: PhoneLoginState) => void;
  onSubmitPassword: (event: FormEvent<HTMLFormElement>) => void;
  onSubmitPhone: (event: FormEvent<HTMLFormElement>) => void;
  submitting: boolean;
  onSendCode: () => void;
  sendingCode: boolean;
  sendCodeCooldown: number;
}

function LoginPanel(props: LoginPanelProps) {
  const {
    loginMode,
    onChangeMode,
    onGoRegister,
    passwordForm,
    phoneForm,
    setPasswordForm,
    setPhoneForm,
    onSubmitPassword,
    onSubmitPhone,
    submitting,
    onSendCode,
    sendingCode,
    sendCodeCooldown
  } = props;

  return (
    <section className="form-panel">
      {loginMode === "password" ? (
        <form className="auth-form" onSubmit={onSubmitPassword}>
          <label className="field">
            <span>{text.username}</span>
            <input
              autoComplete="username"
              onChange={(event) =>
                setPasswordForm({
                  ...passwordForm,
                  username: event.target.value
                })
              }
              placeholder={text.inputUsername}
              type="text"
              value={passwordForm.username}
            />
          </label>

          <label className="field">
            <span>{text.password}</span>
            <input
              autoComplete="current-password"
              onChange={(event) =>
                setPasswordForm({
                  ...passwordForm,
                  password: event.target.value
                })
              }
              placeholder={text.inputPassword}
              type="password"
              value={passwordForm.password}
            />
          </label>

          <div className="form-actions-inline">
            <button
              className="text-action"
              onClick={() => onChangeMode("phone")}
              type="button"
            >
              {text.phoneLogin}
            </button>
            <button className="text-action" onClick={onGoRegister} type="button">
              {text.noAccount}
            </button>
          </div>

          <button className="primary-button" disabled={submitting} type="submit">
            {submitting ? text.loginPending : text.login}
          </button>
        </form>
      ) : (
        <form className="auth-form" onSubmit={onSubmitPhone}>
          <label className="field">
            <span>{text.phone}</span>
            <input
              autoComplete="tel"
              inputMode="numeric"
              maxLength={11}
              onChange={(event) =>
                setPhoneForm({
                  ...phoneForm,
                  phone: event.target.value.replace(/\D/g, "")
                })
              }
              placeholder={text.inputPhone}
              type="tel"
              value={phoneForm.phone}
            />
          </label>

          <label className="field">
            <span>{text.verificationCode}</span>
            <div className="code-row">
              <input
                inputMode="numeric"
                onChange={(event) =>
                  setPhoneForm({
                    ...phoneForm,
                    verificationCode: event.target.value
                  })
                }
                placeholder={text.inputCode}
                type="text"
                value={phoneForm.verificationCode}
              />
              <button
                className="secondary-button"
                disabled={sendingCode || sendCodeCooldown > 0 || !/^\d{11}$/.test(phoneForm.phone)}
                onClick={onSendCode}
                type="button"
              >
                {buildSendCodeLabel(sendCodeCooldown, sendingCode)}
              </button>
            </div>
          </label>

          <div className="form-actions-inline">
            <button
              className="text-action"
              onClick={() => onChangeMode("password")}
              type="button"
            >
              {text.passwordLogin}
            </button>
            <button className="text-action" onClick={onGoRegister} type="button">
              {text.noAccount}
            </button>
          </div>

          <button className="primary-button" disabled={submitting} type="submit">
            {submitting ? text.loginPending : text.login}
          </button>
        </form>
      )}
    </section>
  );
}

interface RegisterPanelProps {
  form: RegisterFormState;
  setForm: (state: RegisterFormState) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  submitting: boolean;
  passwordTooShort: boolean;
  passwordMismatch: boolean;
  hasRegisterValidationError: boolean;
  onSendCode: () => void;
  sendingCode: boolean;
  sendCodeCooldown: number;
}

function RegisterPanel({
  form,
  setForm,
  onSubmit,
  submitting,
  passwordTooShort,
  passwordMismatch,
  hasRegisterValidationError,
  onSendCode,
  sendingCode,
  sendCodeCooldown
}: RegisterPanelProps) {
  return (
    <section className="form-panel">
      <form className="auth-form" onSubmit={onSubmit}>
        <label className="field">
          <span>{text.username}</span>
          <input
            autoComplete="username"
            onChange={(event) => setForm({ ...form, username: event.target.value })}
            placeholder={text.setupUsername}
            type="text"
            value={form.username}
          />
        </label>

        <label className="field">
          <span>{text.password}</span>
          <input
            autoComplete="new-password"
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            placeholder={text.setupPassword}
            type="password"
            value={form.password}
          />
        </label>
        <ValidationHint isValid={!passwordTooShort} isVisible={form.password.length > 0}>
          {text.passwordRuleLength}
        </ValidationHint>

        <label className="field">
          <span>{text.confirmPassword}</span>
          <input
            autoComplete="new-password"
            onChange={(event) =>
              setForm({ ...form, confirmPassword: event.target.value })
            }
            placeholder={text.inputConfirmPassword}
            type="password"
            value={form.confirmPassword}
          />
        </label>
        <ValidationHint
          isValid={!passwordMismatch}
          isVisible={form.confirmPassword.length > 0}
        >
          {text.passwordRuleMatch}
        </ValidationHint>

        <label className="field">
          <span>{text.phone}</span>
          <input
            autoComplete="tel"
            inputMode="numeric"
            maxLength={11}
            onChange={(event) =>
              setForm({
                ...form,
                phone: event.target.value.replace(/\D/g, "")
              })
            }
            placeholder={text.inputPhone}
            type="tel"
            value={form.phone}
          />
        </label>

        <label className="field">
          <span>{text.verificationCode}</span>
          <div className="code-row">
            <input
              inputMode="numeric"
              onChange={(event) =>
                setForm({ ...form, verificationCode: event.target.value })
              }
              placeholder={text.inputCode}
              type="text"
              value={form.verificationCode}
            />
            <button
              className="secondary-button"
              disabled={sendingCode || sendCodeCooldown > 0 || !/^\d{11}$/.test(form.phone)}
              onClick={onSendCode}
              type="button"
            >
              {buildSendCodeLabel(sendCodeCooldown, sendingCode)}
            </button>
          </div>
        </label>

        <label className="field">
          <span>{text.inviteCode}</span>
          <input
            onChange={(event) => setForm({ ...form, inviteCode: event.target.value })}
            placeholder={text.inputInviteCode}
            type="text"
            value={form.inviteCode}
          />
        </label>

        <button
          className="primary-button"
          disabled={submitting || hasRegisterValidationError}
          type="submit"
        >
          {submitting ? text.registerPending : text.register}
        </button>
      </form>
    </section>
  );
}

function ProfilePage({ mode }: { mode: "setup" | "view" }) {
  const navigate = useNavigate();
  const refresh = usePullToRefresh(reloadCurrentPage);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [form, setForm] = useState<ProfileFormState>(emptyProfileForm);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [editing, setEditing] = useState(mode === "setup");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const headerChrome = useOwnerHeaderChrome(profile ?? undefined);

  useEffect(() => {
    let cancelled = false;

    if (!getSession()) {
      navigate("/auth/login", { replace: true });
      return;
    }

    fetchCurrentUser()
      .then(() => fetchMyProfile())
      .then((nextProfile) => {
        if (cancelled) {
          return;
        }

        setProfile(nextProfile);
        setForm(profileToForm(nextProfile));
        setAvatarPreview(nextProfile.avatarUrl);

        if (mode === "setup" && nextProfile.isComplete) {
          navigate("/home", { replace: true });
        }
      })
      .catch((error) => {
        if (!cancelled) {
          handleAuthError(error, navigate);
          setToast({ type: "error", message: extractMessage(error) });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mode, navigate]);

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    const preview = await readFileAsDataUrl(file);
    setAvatarFile(file);
    setAvatarPreview(preview);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.realName.trim()) {
      setToast({ type: "error", message: text.realNameRequired });
      return;
    }

    setSaving(true);

    try {
      let avatarAssetId = form.avatarAssetId;

      if (avatarFile) {
        const preparedImage = await prepareImageUpload(avatarFile);
        const asset = await uploadImage({
          dataUrl: preparedImage.dataUrl,
          fileName: preparedImage.fileName,
          mimeType: preparedImage.mimeType,
          usage: "AVATAR"
        });
        avatarAssetId = asset.id;
      }

      const nextProfile = await saveMyProfile({
        realName: form.realName.trim(),
        phone: form.phone.trim(),
        gender: form.gender,
        birthday: form.birthday.trim(),
        avatarAssetId
      });

      setProfile(nextProfile);
      setForm(profileToForm(nextProfile));
      setAvatarFile(null);
      setAvatarPreview(nextProfile.avatarUrl);
      setToast({ type: "success", message: text.profileSaved });

      if (mode === "setup") {
        navigate("/home", { replace: true });
      } else {
        setEditing(false);
      }
    } catch (error) {
      setToast({ type: "error", message: extractMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  function handleCancelEdit() {
    if (profile) {
      setForm(profileToForm(profile));
      setAvatarPreview(profile.avatarUrl);
    }

    setAvatarFile(null);

    if (mode === "view") {
      setEditing(false);
      return;
    }

    if (profile) {
      setForm(profileToForm(profile));
      setAvatarPreview(profile.avatarUrl);
    }
  }

  if (loading) {
    return <LoadingScreen />;
  }

  const title = mode === "setup" ? text.profileSetupTitle : text.profileViewTitle;
  const lead = mode === "setup" ? text.profileSetupLead : text.profileViewLead;
  const avatar = avatarPreview || profile?.avatarUrl || null;

  return (
    <main className={headerChrome.pageClassName + " profile-scene"} style={headerChrome.pageStyle} {...refresh.handlers}>
      <PullRefreshIndicator pullDistance={refresh.pullDistance} refreshing={refresh.refreshing} />
      <Toast toast={toast} onClose={() => setToast(null)} />
      {headerChrome.header}
      <div className="scene-frame scene-frame-page scene-frame-centered">
        <section className="profile-panel">
          {mode === "view" ? (
            <div className="page-toolbar">
              <button className="ghost-button" onClick={() => navigate("/home")} type="button">
                {text.backHome}
              </button>
            </div>
          ) : null}
          <div className="page-heading">
            <p className="brand-kicker">{text.catchMemory}</p>
            <h1>{title}</h1>
            <p>{lead}</p>
          </div>

          {!editing ? (
            <section className="profile-view-card">
              <AvatarView avatarUrl={avatar} name={form.realName || form.username} />
              <div className="profile-facts">
                <Fact label={text.realName} value={form.realName} />
                <Fact label={text.username} value={form.username} />
                <Fact label={text.phone} value={form.phone} />
                <Fact label={text.gender} value={genderLabel(form.gender)} />
                <Fact label={text.birthday} value={form.birthday || "-"} />
              </div>
              <div className="panel-actions">
                <button className="secondary-pill" onClick={() => navigate("/home")} type="button">
                  {text.backHome}
                </button>
                <button className="primary-button" onClick={() => setEditing(true)} type="button">
                  {text.edit}
                </button>
              </div>
            </section>
          ) : (
            <form className="profile-form" onSubmit={handleSubmit}>
              <label className="avatar-uploader">
                <input accept="image/*" onChange={handleAvatarChange} type="file" />
                <span className="avatar-preview">
                  {avatar ? <img alt="" src={avatar} /> : <b>{avatarInitial(form)}</b>}
                </span>
                <strong>{avatar ? text.avatarChange : text.avatarUpload}</strong>
              </label>

              <div className="form-grid">
                <label className="field">
                  <span>{text.realName}</span>
                  <input
                    onChange={(event) => setForm({ ...form, realName: event.target.value })}
                    placeholder={text.inputRealName}
                    type="text"
                    value={form.realName}
                  />
                </label>

                <div className="field readonly-field">
                  <span>{text.username}</span>
                  <strong>{form.username || "-"}</strong>
                </div>

                <div className="field readonly-field">
                  <span>{text.phone}</span>
                  <strong>{form.phone || "-"}</strong>
                </div>

                <div className="field select-field">
                  <span>{text.gender}</span>
                  <FancySelect
                    ariaLabel={text.gender}
                    onChange={(gender) => setForm({ ...form, gender })}
                    options={genderOptions}
                    value={form.gender}
                  />
                </div>

                <BirthdayField
                  onChange={(birthday) => setForm({ ...form, birthday })}
                  value={form.birthday}
                />
              </div>

              <div className="panel-actions">
                <button className="secondary-pill" onClick={handleCancelEdit} type="button">
                  {mode === "view" ? text.cancelEdit : text.cancel}
                </button>
                <button className="primary-button" disabled={saving} type="submit">
                  {saving ? text.saving : text.save}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}

function HomePage() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [projects, setProjects] = useState<FriendProject[]>([]);
  const [keyword, setKeyword] = useState("");
  const [sort, setSort] = useState("updated");
  const [loading, setLoading] = useState(true);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FriendProject | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const pressTimer = useRef<number | null>(null);
  const refresh = usePullToRefresh(() => loadHome(true));
  const headerChrome = useOwnerHeaderChrome(profile ?? undefined);

  async function loadHome(showToast = false) {
    if (!getSession()) {
      navigate("/auth/login", { replace: true });
      return;
    }

    setLoading(true);

    try {
      await fetchCurrentUser();
      const nextProfile = await fetchMyProfile();

      if (!nextProfile.isComplete) {
        navigate("/profile/setup", { replace: true });
        return;
      }

      const nextProjects = await listProjects({ keyword, sort });
      setProfile(nextProfile);
      setProjects(nextProjects);

      if (showToast) {
        setToast({ type: "success", message: text.refreshed });
      }
    } catch (error) {
      handleAuthError(error, navigate);
      setToast({ type: "error", message: extractMessage(error) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadHome();
  }, [keyword, sort]);

  function startLongPress(projectId: string) {
    if (pressTimer.current) {
      window.clearTimeout(pressTimer.current);
    }

    pressTimer.current = window.setTimeout(() => {
      setActiveProjectId(projectId);
    }, 520);
  }

  function endLongPress() {
    if (pressTimer.current) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  }

  async function removeProject(projectId: string) {
    setDeleting(true);
    try {
      await deleteProject(projectId);
      setProjects((items) => items.filter((item) => item.id !== projectId));
      setDeleteTarget(null);
      setToast({ type: "success", message: text.projectDeleted });
    } catch (error) {
      setToast({ type: "error", message: extractMessage(error) });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <main
      className={headerChrome.pageClassName}
      style={headerChrome.pageStyle}
      {...refresh.handlers}
    >
      <Toast toast={toast} onClose={() => setToast(null)} />
      <PullRefreshIndicator pullDistance={refresh.pullDistance} refreshing={refresh.refreshing} />
      <ConfirmModal
        confirmLabel={text.deleteDialogConfirm}
        isOpen={Boolean(deleteTarget)}
        loading={deleting}
        message={text.deleteDialogLead}
        onCancel={() => {
          if (!deleting) {
            setDeleteTarget(null);
          }
        }}
        onConfirm={() => {
          if (deleteTarget) {
            void removeProject(deleteTarget.id);
          }
        }}
        title={text.deleteDialogTitle}
      />
      {headerChrome.header}

      <div className="scene-frame scene-frame-home">
        <section className="home-controls">
          <label className="search-box">
            <span>{text.searchPlaceholder}</span>
            <input
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={text.searchPlaceholder}
              type="search"
              value={keyword}
            />
          </label>
          <div className="sort-box select-field">
            <span>{text.sortUpdated}</span>
            <FancySelect
              ariaLabel={text.sortUpdated}
              onChange={setSort}
              options={sortOptions}
              value={sort}
            />
          </div>
        </section>

        <section className="harvest-panel">
          <div>
            <p>{text.addMemory}</p>
            <h2>{text.harvest}</h2>
          </div>
          <button className="harvest-button" onClick={() => navigate("/projects/new")} type="button">
            <span>{text.harvest}</span>
          </button>
        </section>

        {loading ? (
          <section className="list-status">{text.loading}</section>
        ) : projects.length === 0 ? (
          <section className="empty-state">
            <h2>{text.emptyTitle}</h2>
            <p>{text.emptyLead}</p>
          </section>
        ) : (
          <section className="project-grid">
            {projects.map((project) => (
              <article
                className={
                  activeProjectId === project.id ? "project-card overlay-active" : "project-card"
                }
                key={project.id}
                onClick={() => navigate(`/projects/${project.id}`)}
                onPointerDown={() => startLongPress(project.id)}
                onPointerLeave={endLongPress}
                onPointerUp={endLongPress}
              >
                {project.coverUrl ? (
                  <img alt={project.friendName} src={project.coverUrl} />
                ) : (
                  <div className="cover-placeholder">{text.noImage}</div>
                )}
                <div className="project-overlay">
                  <strong>{project.friendName}</strong>
                  <span>{formatShortDate(project.updatedAt)}</span>
                </div>
                <div className="project-card-actions">
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      navigate(`/projects/${project.id}/edit`);
                    }}
                    type="button"
                  >
                    {text.edit}
                  </button>
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      setDeleteTarget(project);
                    }}
                    type="button"
                  >
                    {text.delete}
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}

function ProjectFormPage({ mode }: { mode: "new" | "edit" }) {
  const navigate = useNavigate();
  const refresh = usePullToRefresh(reloadCurrentPage);
  const { projectId } = useParams();
  const [form, setForm] = useState<ProjectFormState>(emptyProjectForm);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(mode === "edit");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const headerChrome = useOwnerHeaderChrome();

  useEffect(() => {
    let cancelled = false;

    if (!getSession()) {
      navigate("/auth/login", { replace: true });
      return;
    }

    if (mode === "new" || !projectId) {
      setLoading(false);
      return;
    }

    getProject(projectId)
      .then(({ project }) => {
        if (cancelled) {
          return;
        }

        setForm(projectToForm(project));
        setCoverPreview(project.coverUrl);
      })
      .catch((error) => {
        if (!cancelled) {
          setToast({ type: "error", message: extractMessage(error) });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mode, navigate, projectId]);

  async function handleCoverChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    const preview = await readFileAsDataUrl(file);
    setCoverFile(file);
    setCoverPreview(preview);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);

    try {
      let coverAssetId = form.coverAssetId;

      if (coverFile) {
        const preparedImage = await prepareImageUpload(coverFile);
        const asset = await uploadImage({
          dataUrl: preparedImage.dataUrl,
          fileName: preparedImage.fileName,
          mimeType: preparedImage.mimeType,
          usage: "PROJECT_COVER"
        });
        coverAssetId = asset.id;
      }

      const payload = {
        friendName: form.friendName.trim(),
        friendGender: form.friendGender,
        ownerMessage: form.ownerMessage.trim(),
        coverAssetId
      };
      const response =
        mode === "edit" && projectId
          ? await updateProject(projectId, payload)
          : await createProject(payload);

      navigate(`/projects/${response.project.id}/invite`, {
        replace: true,
        state: {
          notice: text.projectPrepared
        }
      });
    } catch (error) {
      setToast({ type: "error", message: extractMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <main className={headerChrome.pageClassName + " project-edit-scene"} style={headerChrome.pageStyle} {...refresh.handlers}>
      <PullRefreshIndicator pullDistance={refresh.pullDistance} refreshing={refresh.refreshing} />
      <Toast toast={toast} onClose={() => setToast(null)} />
      {headerChrome.header}
      <div className="scene-frame scene-frame-page scene-frame-centered">
        <form className="project-form-card" onSubmit={handleSubmit}>
          <div className="page-toolbar">
            <button
              className="ghost-button"
              onClick={() => {
                if (mode === "edit" && projectId) {
                  navigate(`/projects/${projectId}`);
                  return;
                }

                navigate("/home");
              }}
              type="button"
            >
              {mode === "edit" ? text.returnDetail : text.backHome}
            </button>
          </div>
          <div className="page-heading">
            <p className="brand-kicker">{text.catchMemory}</p>
            <h1>{mode === "new" ? text.projectNewTitle : text.projectEditTitle}</h1>
            <p>{text.profileSetupLead}</p>
          </div>

          <label className="cover-uploader">
            <input accept="image/*" onChange={handleCoverChange} type="file" />
            {coverPreview ? <img alt="" src={coverPreview} /> : <span>{text.coverUpload}</span>}
          </label>

          <div className="form-grid">
            <label className="field">
              <span>{text.friendName}</span>
              <input
                onChange={(event) => setForm({ ...form, friendName: event.target.value })}
                placeholder={text.inputFriendName}
                type="text"
                value={form.friendName}
              />
            </label>

            <div className="field select-field">
              <span>{text.gender}</span>
              <FancySelect
                ariaLabel={text.gender}
                onChange={(friendGender) => setForm({ ...form, friendGender })}
                options={genderOptions}
                value={form.friendGender}
              />
            </div>
          </div>

          <label className="field">
            <span>{text.ownerMessage}</span>
            <textarea
              onChange={(event) => setForm({ ...form, ownerMessage: event.target.value })}
              placeholder={text.inputOwnerMessage}
              value={form.ownerMessage}
            />
          </label>

          <div className="panel-actions">
            <button
              className="secondary-pill"
              onClick={() => {
                if (mode === "edit" && projectId) {
                  navigate(`/projects/${projectId}`);
                  return;
                }

                navigate("/home");
              }}
              type="button"
            >
              {mode === "edit" ? text.cancelEdit : text.backHome}
            </button>
            <button className="primary-button" disabled={saving} type="submit">
              {saving ? text.saving : text.generateInviteLink}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

function InviteSettingsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const refresh = usePullToRefresh(reloadCurrentPage);
  const { projectId } = useParams();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [form, setForm] = useState<InviteFormState>(defaultInviteForm);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [currentInviteId, setCurrentInviteId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const shareUrlRef = useRef<HTMLTextAreaElement | null>(null);
  const headerChrome = useOwnerHeaderChrome();

  useEffect(() => {
    if (!projectId) {
      navigate("/home", { replace: true });
      return;
    }

    if (!getSession()) {
      navigate("/auth/login", { replace: true });
      return;
    }

    let cancelled = false;

    Promise.all([getProject(projectId), getCurrentInvite(projectId)])
      .then(([projectResponse, inviteResponse]) => {
        if (cancelled) {
          return;
        }

        setProject(projectResponse.project);
        setShareUrl(inviteResponse.shareUrl);
        setCurrentInviteId(inviteResponse.invite?.id ?? null);
      })
      .catch((error) => {
        if (!cancelled) {
          setToast({ type: "error", message: extractMessage(error) });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [navigate, projectId]);

  async function handleGenerateInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!projectId) {
      return;
    }

    setSaving(true);

    try {
      const response = await createProjectInvite(projectId, {
        customCode: form.customCode.trim() || undefined,
        expiresAt: buildInviteExpiryDate(form.expiryOption)
      });

      setProject((current) =>
        current
          ? {
              ...current,
              invite: response.invite
            }
          : current
      );
      setCurrentInviteId(response.invite.id);
      setShareUrl(response.shareUrl);
      setToast({ type: "success", message: text.inviteGenerated });
    } catch (error) {
      setToast({ type: "error", message: extractMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyInvite() {
    if (!shareUrl) {
      return;
    }

    const copied = await copyText(shareUrl);

    if (copied) {
      setToast({ type: "success", message: text.inviteCopied });
      return;
    }

    shareUrlRef.current?.focus();
    shareUrlRef.current?.select();
    setToast({ type: "error", message: text.copyFailed });
  }

  async function handleRevokeInvite() {
    if (!currentInviteId) {
      return;
    }

    try {
      await revokeProjectInvite(currentInviteId);
      setProject((current) =>
        current?.invite
          ? {
              ...current,
              invite: {
                ...current.invite,
                status: "REVOKED"
              }
            }
          : current
      );
      setToast({ type: "success", message: text.inviteRevoked });
    } catch (error) {
      setToast({ type: "error", message: extractMessage(error) });
    }
  }

  if (loading || !project) {
    return <LoadingScreen />;
  }

  return (
    <main className={headerChrome.pageClassName + " detail-scene"} style={headerChrome.pageStyle} {...refresh.handlers}>
      <PullRefreshIndicator pullDistance={refresh.pullDistance} refreshing={refresh.refreshing} />
      <Toast toast={toast} onClose={() => setToast(null)} />
      {headerChrome.header}
      <div className="scene-frame scene-frame-page">
        <form className="project-form-card invite-form-card" onSubmit={handleGenerateInvite}>
          <div className="page-toolbar detail-toolbar">
            <button
              className="ghost-button"
              onClick={() => navigate(`/projects/${project.id}`)}
              type="button"
            >
              {text.returnDetail}
            </button>
          </div>
          <div className="page-heading">
            <p className="brand-kicker">{text.catchMemory}</p>
            <h1>{text.inviteSetupTitle}</h1>
            <p>
              {(location.state as { notice?: string } | null)?.notice ?? text.inviteSetupLead}
            </p>
          </div>

          <section className="invite-preview-card">
            <div className="detail-cover compact">
              {project.coverUrl ? (
                <img alt={project.friendName} src={project.coverUrl} />
              ) : (
                <div className="cover-placeholder">{text.noImage}</div>
              )}
            </div>
            <div className="detail-content">
              <h2>{project.friendName}</h2>
              <p>{project.ownerMessage || text.detailPlaceholder}</p>
              <div className="detail-meta">
                <span>{genderLabel(project.friendGender)}</span>
                <span>{project.isCompleted ? text.responseCompleted : text.responsePending}</span>
              </div>
            </div>
          </section>

          <div className="form-grid">
            <label className="field">
              <span>{text.inviteCustomCode}</span>
              <input
                maxLength={24}
                onChange={(event) =>
                  setForm({ ...form, customCode: event.target.value.toUpperCase() })
                }
                placeholder={text.inviteCustomCodePlaceholder}
                type="text"
                value={form.customCode}
              />
            </label>

            <div className="field select-field">
              <span>{text.inviteExpiry}</span>
              <FancySelect
                ariaLabel={text.inviteExpiry}
                onChange={(expiryOption) => setForm({ ...form, expiryOption })}
                options={inviteExpiryOptions}
                value={form.expiryOption}
              />
            </div>
          </div>

          <div className="panel-actions">
            <button
              className="secondary-pill"
              onClick={() => navigate(`/projects/${project.id}`)}
              type="button"
            >
              {text.returnDetail}
            </button>
            <button className="primary-button" disabled={saving} type="submit">
              {saving ? text.inviteGenerating : text.inviteGenerate}
            </button>
          </div>

          <section className="invite-current-card">
            <div className="section-heading">
              <h3>{text.inviteCurrent}</h3>
              {project.invite ? (
                <span className={`status-pill ${project.invite.status.toLowerCase()}`}>
                  {inviteStatusLabel(project.invite.status)}
                </span>
              ) : null}
            </div>

            {project.invite ? (
              <>
                <div className="fact-grid">
                  <Fact label={text.inviteCustomCode} value={project.invite.codeValue || "-"} />
                  <Fact label={text.inviteExpiry} value={formatShortDate(project.invite.expiresAt)} />
                  <Fact label={text.inviteAccessCount} value={String(project.invite.accessCount)} />
                  <Fact
                    label={text.inviteLastAccess}
                    value={
                      project.invite.lastAccessAt
                        ? formatShortDate(project.invite.lastAccessAt)
                        : "-"
                    }
                  />
                </div>
                {shareUrl ? (
                  <label className="field">
                    <span>{text.inviteLinkReady}</span>
                    <textarea
                      className="share-url-box"
                      readOnly
                      ref={shareUrlRef}
                      value={shareUrl}
                    />
                  </label>
                ) : null}
                <div className="panel-actions wrap">
                  {shareUrl ? (
                    <>
                      <button className="secondary-pill" onClick={handleCopyInvite} type="button">
                        {text.inviteCopy}
                      </button>
                      <a className="secondary-pill" href={shareUrl} rel="noreferrer" target="_blank">
                        {text.openInviteLink}
                      </a>
                    </>
                  ) : null}
                  <button className="ghost-button danger" onClick={handleRevokeInvite} type="button">
                    {text.inviteRevoke}
                  </button>
                </div>
              </>
            ) : (
              <p className="detail-empty-note">{text.inviteNoRecord}</p>
            )}
          </section>
        </form>
      </div>
    </main>
  );
}

function ProjectDetailPage() {
  const navigate = useNavigate();
  const refresh = usePullToRefresh(reloadCurrentPage);
  const { projectId } = useParams();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);
  const headerChrome = useOwnerHeaderChrome();

  useEffect(() => {
    if (!projectId) {
      navigate("/home", { replace: true });
      return;
    }

    if (!getSession()) {
      navigate("/auth/login", { replace: true });
      return;
    }

    let cancelled = false;

    getProject(projectId)
      .then(({ project: nextProject }) => {
        if (!cancelled) {
          setProject(nextProject);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setToast({ type: "error", message: extractMessage(error) });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [navigate, projectId]);

  if (loading || !project) {
    return <LoadingScreen />;
  }

  return (
    <main className={headerChrome.pageClassName + " detail-scene"} style={headerChrome.pageStyle} {...refresh.handlers}>
      <PullRefreshIndicator pullDistance={refresh.pullDistance} refreshing={refresh.refreshing} />
      <Toast toast={toast} onClose={() => setToast(null)} />
      {headerChrome.header}
      <div className="scene-frame scene-frame-page">
        <div className="page-toolbar detail-toolbar">
          <button className="ghost-button" onClick={() => navigate("/home")} type="button">
            {text.backHome}
          </button>
        </div>
        <section className="detail-card">
          <div className="detail-cover">
            {project.coverUrl ? (
              <img alt={project.friendName} src={project.coverUrl} />
            ) : (
              <div className="cover-placeholder">{text.noImage}</div>
            )}
          </div>
          <div className="detail-content">
            <p className="brand-kicker">{text.catchMemory}</p>
            <h1>{project.friendName}</h1>
            <section className="message-highlight-card">
              <span>{text.ownerMessageCardTitle}</span>
              <p>{project.ownerMessage || text.detailPlaceholder}</p>
            </section>
            <div className="detail-meta">
              <span>{genderLabel(project.friendGender)}</span>
              <span>{formatAgeLabel(project.friendDetails.birthday)}</span>
              <span
                className={`status-pill inline ${project.invite ? project.invite.status.toLowerCase() : "muted"}`}
              >
                {project.invite ? inviteStatusLabel(project.invite.status) : text.inviteMissing}
              </span>
            </div>
            <p className="detail-created-at">
              {text.createdAtLabel}
              {formatDateTime(project.createdAt)}
            </p>
            <div className="panel-actions wrap">
              <button
                className="primary-button"
                onClick={() => navigate(`/projects/${project.id}/edit`)}
                type="button"
              >
                {text.edit}
              </button>
              <button
                className="secondary-pill"
                onClick={() => navigate(`/projects/${project.id}/invite`)}
                type="button"
              >
                {text.inviteManage}
              </button>
              {project.coverUrl ? (
                <a className="secondary-pill" href={project.coverUrl} rel="noreferrer" target="_blank">
                  {text.downloadImage}
                </a>
              ) : null}
            </div>
          </div>
        </section>

        <section className="detail-info-grid">
          <article className="detail-side-card">
            <div className="section-heading">
              <h2>{text.sectionFriendDetails}</h2>
              {project.friendDetails.hasResponse ? (
                <span className="status-pill active">{text.responseCompleted}</span>
              ) : (
                <span className="status-pill muted">{text.responsePending}</span>
              )}
            </div>

            {project.friendDetails.hasResponse ? (
              <div className="fact-grid">
                <Fact label={text.birthday} value={project.friendDetails.birthday || "-"} />
                <Fact label={text.friendQQ} value={project.friendDetails.qq || "-"} />
                <Fact label={text.phone} value={project.friendDetails.phone || "-"} />
                <Fact label={text.friendWechat} value={project.friendDetails.wechat || "-"} />
                <Fact label={text.friendMessage} value={project.friendDetails.friendMessage || "-"} />
                <Fact
                  label={text.sortUpdated}
                  value={
                    project.friendDetails.updatedAt
                      ? formatShortDate(project.friendDetails.updatedAt)
                      : "-"
                  }
                />
              </div>
            ) : (
              <p className="detail-empty-note">{text.friendPending}</p>
            )}
          </article>

          <article className="detail-side-card">
            <div className="section-heading">
              <h2>{text.sectionInvitePreview}</h2>
              {project.invite ? (
                <span className={`status-pill ${project.invite.status.toLowerCase()}`}>
                  {inviteStatusLabel(project.invite.status)}
                </span>
              ) : null}
            </div>

            {project.invite ? (
              <div className="fact-grid">
                <Fact label={text.inviteCustomCode} value={project.invite.codeValue || "-"} />
                <Fact label={text.inviteExpiry} value={formatShortDate(project.invite.expiresAt)} />
                <Fact label={text.inviteAccessCount} value={String(project.invite.accessCount)} />
                <Fact
                  label={text.inviteLastAccess}
                  value={
                    project.invite.lastAccessAt
                      ? formatShortDate(project.invite.lastAccessAt)
                      : "-"
                  }
                />
              </div>
            ) : (
              <p className="detail-empty-note">{text.inviteNoRecord}</p>
            )}
          </article>
        </section>

        <FeatureModuleCard
          actionLabel={text.redBeanOpen}
          kicker={text.redBeanSubtitle}
          onAction={() => navigate(`/projects/${project.id}/redbean`)}
          title={text.redBeanTitle}
        >
          {text.redBeanLead}
        </FeatureModuleCard>

        <ProjectMessagesPanel projectId={project.id} />
      </div>
    </main>
  );
}

function GuestInvitePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const refresh = usePullToRefresh(reloadCurrentPage);
  const { publicSlug } = useParams();
  const [preview, setPreview] = useState<InvitePreviewResponse | null>(null);
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [viewer, setViewer] = useState<GuestProjectResponse["viewer"] | null>(null);
  const [guestEditing, setGuestEditing] = useState(true);
  const [guestToken, setGuestToken] = useState("");
  const [code, setCode] = useState("");
  const [form, setForm] = useState<GuestDetailFormState>(emptyGuestDetailForm);
  const [loading, setLoading] = useState(true);
  const [redeeming, setRedeeming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    setCode(query.get("code") ?? "");
  }, [location.search]);

  useEffect(() => {
    if (!publicSlug) {
      return;
    }

    const slug = publicSlug;
    let cancelled = false;

    async function loadInvitePage() {
      setLoading(true);

      try {
        const invitePreview = await getInvitePreview(slug);

        if (cancelled) {
          return;
        }

        setPreview(invitePreview);

        const storedSession = getGuestSession(slug);

        if (
          storedSession &&
          storedSession.projectId === invitePreview.project.projectId &&
          new Date(storedSession.expiresAt).getTime() > Date.now()
        ) {
          try {
            const response = await fetchGuestProject(
              storedSession.projectId,
              storedSession.accessToken
            );

            if (cancelled) {
              return;
            }

            setGuestToken(storedSession.accessToken);
            setProject(response.project);
            setViewer(response.viewer);
            setForm(friendDetailsToForm(response.project));
            setGuestEditing(!response.project.isCompleted);
          } catch {
            clearGuestSession(slug);
          }
        }
      } catch (error) {
        if (!cancelled) {
          setToast({ type: "error", message: extractMessage(error) });
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadInvitePage();

    return () => {
      cancelled = true;
    };
  }, [publicSlug]);

  async function handleRedeemInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!publicSlug) {
      return;
    }

    const slug = publicSlug;
    setRedeeming(true);

    try {
      const response = await redeemGuestInvite(slug, code.trim());
      setGuestToken(response.accessToken);
      setProject(response.project);
      setViewer(response.viewer);
      setForm(friendDetailsToForm(response.project));
      setGuestEditing(!response.project.isCompleted);
    } catch (error) {
      setToast({ type: "error", message: extractMessage(error) });
    } finally {
      setRedeeming(false);
    }
  }

  async function handleCompleteGuest() {
    if (!project || !guestToken) {
      return;
    }

    const slug = publicSlug;
    setSaving(true);

    try {
      const response = await saveGuestProject(project.id, guestToken, {
        birthday: form.birthday.trim(),
        qq: form.qq.trim(),
        phone: form.phone.trim(),
        wechat: form.wechat.trim(),
        friendMessage: form.friendMessage.trim(),
        markCompleted: true
      });

      setProject(response.project);
      setViewer(response.viewer);
      setForm(friendDetailsToForm(response.project));
      setGuestEditing(false);
      setToast({ type: "success", message: text.friendDetailsCompleted });
    } catch (error) {
      if (slug) {
        clearGuestSession(slug);
      }
      setToast({ type: "error", message: extractMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <LoadingScreen />;
  }

  if (project && viewer) {
    return (
      <main className="page-shell detail-scene" {...refresh.handlers}>
        <PullRefreshIndicator pullDistance={refresh.pullDistance} refreshing={refresh.refreshing} />
        <Toast toast={toast} onClose={() => setToast(null)} />
        <div className="scene-frame scene-frame-page">
          <section className="detail-card guest-detail-card">
            <div className="detail-cover">
              {project.coverUrl ? (
                <img alt={project.friendName} src={project.coverUrl} />
              ) : (
                <div className="cover-placeholder">{text.noImage}</div>
              )}
            </div>
            <div className="detail-content">
              <p className="brand-kicker">{text.catchMemory}</p>
              <h1>{project.friendName}</h1>
              <section className="message-highlight-card">
                <span>{text.ownerMessageCardTitle}</span>
                <p>{project.ownerMessage || text.detailPlaceholder}</p>
              </section>
              <div className="detail-meta">
                <span>{genderLabel(project.friendGender)}</span>
                <span>{formatAgeLabel(project.friendDetails.birthday)}</span>
                <span
                  className={`status-pill inline ${project.invite ? project.invite.status.toLowerCase() : "muted"}`}
                >
                  {project.invite ? inviteStatusLabel(project.invite.status) : text.inviteMissing}
                </span>
              </div>
              <p className="detail-created-at">
                {text.expireAtLabel}
                {formatDateTime(viewer.expiresAt)}
              </p>
              {project.coverUrl ? (
                <div className="panel-actions">
                  <a className="secondary-pill" href={project.coverUrl} rel="noreferrer" target="_blank">
                    {text.downloadImage}
                  </a>
                </div>
              ) : null}
            </div>
          </section>

          <section className="guest-form-card">
            <div className="page-heading align-left">
              <p className="brand-kicker">{text.catchMemory}</p>
              <h2>{text.friendFillTitle}</h2>
              <p>{text.friendFillLead}</p>
            </div>

            {guestEditing ? (
              <>
                <div className="form-grid">
                  <BirthdayField
                    onChange={(birthday) => setForm({ ...form, birthday })}
                    value={form.birthday}
                  />
                  <label className="field">
                    <span>{text.friendQQ}</span>
                    <input
                      onChange={(event) => setForm({ ...form, qq: event.target.value })}
                      placeholder={text.inputQQ}
                      type="text"
                      value={form.qq}
                    />
                  </label>
                  <label className="field">
                    <span>{text.phone}</span>
                    <input
                      onChange={(event) => setForm({ ...form, phone: event.target.value })}
                      placeholder={text.inputPhone}
                      type="tel"
                      value={form.phone}
                    />
                  </label>
                  <label className="field">
                    <span>{text.friendWechat}</span>
                    <input
                      onChange={(event) => setForm({ ...form, wechat: event.target.value })}
                      placeholder={text.inputWechat}
                      type="text"
                      value={form.wechat}
                    />
                  </label>
                </div>

                <label className="field">
                  <span>{text.friendMessage}</span>
                  <textarea
                    onChange={(event) => setForm({ ...form, friendMessage: event.target.value })}
                    placeholder={text.inputFriendMessage}
                    value={form.friendMessage}
                  />
                </label>
              </>
            ) : (
              <>
                <div className="feedback success compact">{text.detailLocked}</div>
                <div className="fact-grid guest-fact-grid">
                  <Fact label={text.birthday} value={form.birthday || "-"} />
                  <Fact label={text.friendQQ} value={form.qq || "-"} />
                  <Fact label={text.phone} value={form.phone || "-"} />
                  <Fact label={text.friendWechat} value={form.wechat || "-"} />
                  <Fact label={text.friendMessage} value={form.friendMessage || "-"} />
                </div>
              </>
            )}

            <div className="panel-actions wrap">
              <button
                className={guestEditing ? "primary-button" : "secondary-pill"}
                disabled={saving}
                onClick={() => {
                  if (guestEditing) {
                    void handleCompleteGuest();
                    return;
                  }

                  setGuestEditing(true);
                }}
                type="button"
              >
                {saving
                  ? text.saving
                  : guestEditing
                    ? text.finishDetail
                    : text.reopenDetailEdit}
              </button>
            </div>
          </section>

          <FeatureModuleCard
            actionLabel={text.redBeanOpen}
            kicker={text.redBeanSubtitle}
            onAction={() => navigate(`/invite/${publicSlug}/redbean`)}
            title={text.redBeanTitle}
          >
            {text.redBeanLead}
          </FeatureModuleCard>

          <ProjectMessagesPanel accessToken={guestToken} projectId={project.id} />
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell detail-scene guest-entry-scene" {...refresh.handlers}>
      <PullRefreshIndicator pullDistance={refresh.pullDistance} refreshing={refresh.refreshing} />
      <Toast toast={toast} onClose={() => setToast(null)} />
      <div className="scene-frame scene-frame-page scene-frame-centered">
        <section className="project-form-card invite-entry-card">
          <div className="page-heading">
            <p className="brand-kicker">{text.catchMemory}</p>
            <h1>{text.inviteOpenTitle}</h1>
            <p>{text.inviteOpenLead}</p>
          </div>

          {preview ? (
            <section className="invite-preview-card">
              <div className="detail-cover compact">
                {preview.project.coverUrl ? (
                  <img alt={preview.project.friendName} src={preview.project.coverUrl} />
                ) : (
                  <div className="cover-placeholder">{text.noImage}</div>
                )}
              </div>
              <div className="detail-content">
                <h2>{preview.project.friendName}</h2>
                <p>{preview.project.ownerMessage || text.detailPlaceholder}</p>
                <div className="detail-meta">
                  <span>{genderLabel(preview.project.friendGender)}</span>
                  <span className={`status-pill ${preview.invite.status.toLowerCase()}`}>
                    {inviteStatusLabel(preview.invite.status)}
                  </span>
                </div>
              </div>
            </section>
          ) : null}

          <form className="auth-form" onSubmit={handleRedeemInvite}>
            <label className="field">
              <span>{text.inviteCustomCode}</span>
              <input
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder={text.redeemCode}
                type="text"
                value={code}
              />
            </label>

            <button className="primary-button" disabled={redeeming} type="submit">
              {redeeming ? text.redeeming : text.redeemInvite}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

function useOwnerHeaderChrome(profileOverride?: UserProfile) {
  const navigate = useNavigate();
  const headerRef = useRef<HTMLElement | null>(null);
  const [headerProfile, setHeaderProfile] = useState<UserProfile | null>(profileOverride ?? null);
  const [headerHidden, setHeaderHidden] = useState(false);
  const [manualHeaderHidden, setManualHeaderHidden] = useState(true);
  const [headerHeight, setHeaderHeight] = useState(96);

  useEffect(() => {
    if (profileOverride) {
      setHeaderProfile(profileOverride);
    }
  }, [profileOverride]);

  useEffect(() => {
    if (profileOverride || !getSession()) {
      return;
    }

    let cancelled = false;

    fetchMyProfile()
      .then((profile) => {
        if (!cancelled) {
          setHeaderProfile(profile);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [profileOverride]);

  useEffect(() => {
    function onScroll() {
      setHeaderHidden(window.scrollY > 18);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useLayoutEffect(() => {
    function measureHeader() {
      const nextHeight = headerRef.current?.offsetHeight ?? 96;
      setHeaderHeight((currentHeight) =>
        Math.abs(currentHeight - nextHeight) > 1 ? nextHeight : currentHeight
      );
    }

    measureHeader();

    if (!headerRef.current || typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measureHeader);
      return () => window.removeEventListener("resize", measureHeader);
    }

    const observer = new ResizeObserver(() => measureHeader());
    observer.observe(headerRef.current);
    window.addEventListener("resize", measureHeader);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measureHeader);
    };
  }, [headerProfile?.avatarUrl, headerProfile?.realName, headerProfile?.username]);

  const hideHeader = headerHidden || manualHeaderHidden;
  const pageClassName = hideHeader
    ? "owner-page header-collapsed"
    : "owner-page header-expanded";
  const pageStyle = {
    ["--home-header-offset" as const]: `${hideHeader ? 36 : headerHeight + 28}px`
  } as CSSProperties;
  const headerDisplayName =
    headerProfile?.realName?.trim() || headerProfile?.username || text.catchMemory;
  const profileTarget = headerProfile?.isComplete ? "/profile/edit" : "/profile/setup";

  return {
    pageClassName,
    pageStyle,
    header: (
      <>
        <header
          className={hideHeader ? "home-header hidden" : "home-header"}
          ref={headerRef}
        >
          <button
            className="header-avatar"
            onClick={() => navigate(profileTarget)}
            type="button"
          >
            {headerProfile?.avatarUrl ? (
              <img alt="" src={headerProfile.avatarUrl} />
            ) : (
              <span>{headerDisplayName[0] || text.title[0]}</span>
            )}
          </button>
          <div>
            <p>{text.homeTitle}</p>
            <h1>{headerDisplayName}</h1>
          </div>
          <div className="header-actions">
            <button
              className="ghost-button"
              onClick={() => setManualHeaderHidden(true)}
              type="button"
            >
              {text.collapseHeader}
            </button>
            <button
              className="ghost-button danger"
              onClick={() => logoutAndNavigate(navigate)}
              type="button"
            >
              {text.logout}
            </button>
          </div>
        </header>

        {manualHeaderHidden ? (
          <button
            aria-label={text.showHeader}
            className="header-restore-triangle"
            onClick={() => setManualHeaderHidden(false)}
            type="button"
          >
            <span className="header-restore-triangle-shell">
              <span className="header-restore-triangle-core" />
            </span>
          </button>
        ) : null}
      </>
    )
  };
}

function FeatureModuleCard({
  title,
  kicker,
  children,
  actionLabel,
  onAction
}: {
  title: string;
  kicker: string;
  children: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <section className="detail-side-card module-card">
      <div className="module-card-copy">
        <p className="brand-kicker">{kicker}</p>
        <h2>{title}</h2>
        <p>{children}</p>
      </div>
      <button className="primary-button" onClick={onAction} type="button">
        {actionLabel}
      </button>
    </section>
  );
}

function ProjectGalleryPage({ mode }: { mode: "owner" | "guest" }) {
  const navigate = useNavigate();
  const refresh = usePullToRefresh(reloadCurrentPage);
  const { projectId, publicSlug } = useParams();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pressTimer = useRef<number | null>(null);
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [guestToken, setGuestToken] = useState("");
  const [items, setItems] = useState<ProjectGalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [galleryEditing, setGalleryEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProjectGalleryItem | null>(null);
  const [lightboxItem, setLightboxItem] = useState<ProjectGalleryItem | null>(null);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const headerChrome = useOwnerHeaderChrome();

  useEffect(() => {
    let cancelled = false;

    async function loadOwnerGallery(currentProjectId: string) {
      if (!getSession()) {
        navigate("/auth/login", { replace: true });
        return;
      }

      const [projectResponse, galleryItems] = await Promise.all([
        getProject(currentProjectId),
        listProjectGallery(currentProjectId)
      ]);

      if (cancelled) {
        return;
      }

      setProject(projectResponse.project);
      setItems(galleryItems);
      setGuestToken("");
    }

    async function loadGuestGallery(currentSlug: string) {
      const storedSession = getGuestSession(currentSlug);

      if (!storedSession) {
        navigate(`/invite/${currentSlug}`, { replace: true });
        return;
      }

      const [projectResponse, galleryItems] = await Promise.all([
        fetchGuestProject(storedSession.projectId, storedSession.accessToken),
        listProjectGallery(storedSession.projectId, storedSession.accessToken)
      ]);

      if (cancelled) {
        return;
      }

      setProject(projectResponse.project);
      setItems(galleryItems);
      setGuestToken(storedSession.accessToken);
    }

    setLoading(true);
    setLoadError(null);

    (mode === "owner" && projectId
      ? loadOwnerGallery(projectId)
      : mode === "guest" && publicSlug
        ? loadGuestGallery(publicSlug)
        : Promise.reject(new Error(text.genericError)))
      .catch((error) => {
        if (cancelled) {
          return;
        }

        if (mode === "guest" && publicSlug) {
          clearGuestSession(publicSlug);
        }

        setLoadError(extractMessage(error));
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mode, navigate, projectId, publicSlug]);

  useEffect(() => {
    return () => {
      if (pressTimer.current) {
        window.clearTimeout(pressTimer.current);
      }
    };
  }, []);

  function triggerUpload() {
    if (items.length >= 20) {
      setToast({ type: "error", message: text.redBeanLimitReached });
      return;
    }

    fileInputRef.current?.click();
  }

  function startLongPress(itemId: string) {
    if (pressTimer.current) {
      window.clearTimeout(pressTimer.current);
    }

    pressTimer.current = window.setTimeout(() => {
      setActiveItemId(itemId);
    }, 520);
  }

  function endLongPress() {
    if (pressTimer.current) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  }

  async function handleUploadChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file || !project) {
      return;
    }

    if (items.length >= 20) {
      setToast({ type: "error", message: text.redBeanLimitReached });
      return;
    }

    setUploading(true);

    try {
      const preparedImage = await prepareImageUpload(file);
      const nextItem = await uploadProjectGalleryImage(
        project.id,
        {
          dataUrl: preparedImage.dataUrl,
          fileName: preparedImage.fileName,
          mimeType: preparedImage.mimeType
        },
        mode === "guest" ? guestToken : undefined
      );

      setItems((current) => [nextItem, ...current]);
      setToast({ type: "success", message: text.redBeanUploadSuccess });
    } catch (error) {
      setToast({ type: "error", message: extractMessage(error) });
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteTarget() {
    if (!deleteTarget) {
      return;
    }

    setDeleting(true);

    try {
      await deleteProjectGalleryItem(deleteTarget.id, mode === "guest" ? guestToken : undefined);
      setItems((current) => current.filter((item) => item.id !== deleteTarget.id));
      setLightboxItem((current) => (current?.id === deleteTarget.id ? null : current));
      setDeleteTarget(null);
      setToast({ type: "success", message: text.redBeanDeleteSuccess });
    } catch (error) {
      setToast({ type: "error", message: extractMessage(error) });
    } finally {
      setDeleting(false);
    }
  }

  async function handleDownload(item: ProjectGalleryItem) {
    try {
      await downloadRemoteImage(
        item.url,
        buildGalleryDownloadName(project?.friendName ?? text.redBeanTitle, item)
      );
    } catch {
      setToast({ type: "error", message: text.genericError });
    }
  }

  if (loading || !project) {
    if (!loading && loadError) {
      return (
        <main
          className={mode === "owner" ? headerChrome.pageClassName : "page-shell"}
          style={mode === "owner" ? headerChrome.pageStyle : undefined}
          {...refresh.handlers}
        >
          <PullRefreshIndicator
            pullDistance={refresh.pullDistance}
            refreshing={refresh.refreshing}
          />
          {mode === "owner" ? headerChrome.header : null}
          <div className="scene-frame scene-frame-page scene-frame-centered">
            <section className="list-status">{loadError}</section>
          </div>
        </main>
      );
    }

    return <LoadingScreen />;
  }

  return (
    <main
      className={mode === "owner" ? `${headerChrome.pageClassName} detail-scene` : "page-shell detail-scene"}
      style={mode === "owner" ? headerChrome.pageStyle : undefined}
      {...refresh.handlers}
    >
      <PullRefreshIndicator pullDistance={refresh.pullDistance} refreshing={refresh.refreshing} />
      <Toast toast={toast} onClose={() => setToast(null)} />
      {mode === "owner" ? headerChrome.header : null}
      <ConfirmModal
        confirmLabel={text.redBeanDeleteConfirm}
        isOpen={Boolean(deleteTarget)}
        loading={deleting}
        message={text.redBeanDeleteLead}
        onCancel={() => {
          if (!deleting) {
            setDeleteTarget(null);
          }
        }}
        onConfirm={() => {
          void handleDeleteTarget();
        }}
        title={text.redBeanDeleteTitle}
      />
      <ImageLightboxModal
        item={lightboxItem}
        onClose={() => {
          setLightboxItem(null);
          setActiveItemId(null);
        }}
        projectName={project.friendName}
      />
      <div className="scene-frame scene-frame-page">
        <section className="detail-side-card gallery-page-card">
          <div className="page-toolbar detail-toolbar gallery-toolbar">
            <div className="gallery-toolbar-main">
              <button
                className="ghost-button"
                onClick={() =>
                  navigate(
                    mode === "owner"
                      ? `/projects/${project.id}`
                      : `/invite/${publicSlug ?? ""}`
                  )
                }
                type="button"
              >
                {text.returnDetail}
              </button>
              <button
                className={galleryEditing ? "primary-button" : "secondary-pill"}
                onClick={() => {
                  setGalleryEditing((current) => {
                    const nextEditing = !current;

                    if (!nextEditing) {
                      setDeleteTarget(null);
                    }

                    return nextEditing;
                  });
                }}
                type="button"
              >
                {galleryEditing ? text.redBeanDoneEdit : text.redBeanEdit}
              </button>
            </div>
            <div className="gallery-upload-row">
              <button
                className="primary-button gallery-upload-button"
                disabled={uploading}
                onClick={triggerUpload}
                type="button"
              >
                {uploading ? text.saving : text.redBeanUpload}
              </button>
            </div>
          </div>

          <div className="gallery-hero">
            <div>
              <p className="brand-kicker">{text.redBeanSubtitle}</p>
              <h1>{project.friendName}</h1>
            </div>
          </div>
          <input
            accept="image/*"
            hidden
            onChange={handleUploadChange}
            ref={fileInputRef}
            type="file"
          />

          {items.length === 0 ? (
            <section className="empty-state gallery-empty-state">
              <h2>{text.redBeanTitle}</h2>
              <p>{text.redBeanEmpty}</p>
            </section>
          ) : (
            <section className="gallery-grid">
              {items.map((item) => (
                <article
                  className={activeItemId === item.id ? "gallery-card overlay-active" : "gallery-card"}
                  key={item.id}
                  onPointerDown={() => startLongPress(item.id)}
                  onPointerLeave={endLongPress}
                  onPointerUp={endLongPress}
                >
                  <img alt={item.originalName || project.friendName} src={item.url} />
                  {galleryEditing ? (
                    <button
                      className="gallery-delete-button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setActiveItemId(null);
                        setDeleteTarget(item);
                      }}
                      type="button"
                    >
                      {text.delete}
                    </button>
                  ) : null}
                  <div className="gallery-card-overlay">
                    <button
                      className="secondary-pill"
                      onClick={(event) => {
                        event.stopPropagation();
                        setActiveItemId(null);
                        setLightboxItem(item);
                      }}
                      type="button"
                    >
                      {text.browseImage}
                    </button>
                    <button
                      aria-label={text.downloadImage}
                      className="gallery-download-button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setActiveItemId(null);
                        void handleDownload(item);
                      }}
                      type="button"
                    >
                      <span className="gallery-download-icon" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="gallery-card-caption">
                    <strong>{item.uploadedByName || project.friendName}</strong>
                    <span>{formatShortDate(item.createdAt)}</span>
                  </div>
                </article>
              ))}
            </section>
          )}
        </section>
      </div>
    </main>
  );
}

function ImageLightboxModal({
  item,
  onClose,
  projectName
}: {
  item: ProjectGalleryItem | null;
  onClose: () => void;
  projectName: string;
}) {
  if (!item) {
    return null;
  }

  return (
    <div className="lightbox-backdrop" onClick={onClose} role="presentation">
      <section
        aria-modal="true"
        className="lightbox-card"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <button
          aria-label={text.browseClose}
          className="lightbox-close"
          onClick={onClose}
          type="button"
        >
          ×
        </button>
        <img alt={item.originalName || projectName} src={item.url} />
      </section>
    </div>
  );
}

function ProjectMessagesPanel({
  projectId,
  accessToken
}: {
  projectId: string;
  accessToken?: string;
}) {
  const [items, setItems] = useState<ProjectMessage[]>([]);
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    listProjectMessages(projectId, accessToken)
      .then((nextItems) => {
        if (!cancelled) {
          setItems(nextItems);
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(extractMessage(requestError));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, accessToken]);

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSending(true);

    try {
      const nextItems = await sendProjectMessage(projectId, content, accessToken);
      setItems(nextItems);
      setContent("");
    } catch (requestError) {
      setError(extractMessage(requestError));
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="detail-side-card messages-card">
      <div className="section-heading">
        <h2>{text.whisperTitle}</h2>
      </div>

      {error ? <div className="feedback error compact">{error}</div> : null}

      {loading ? (
        <div className="list-status compact">{text.loading}</div>
      ) : items.length === 0 ? (
        <p className="detail-empty-note">{text.whisperEmpty}</p>
      ) : (
        <div className="message-list">
          {items.map((item) => (
            <article className={`message-bubble ${item.senderType.toLowerCase()}`} key={item.id}>
              <div className="message-meta">
                <strong>{item.senderDisplayName}</strong>
                <span>{formatMessageTime(item.createdAt)}</span>
              </div>
              <p>{item.content}</p>
            </article>
          ))}
        </div>
      )}

      <form className="message-composer" onSubmit={handleSend}>
        <textarea
          onChange={(event) => setContent(event.target.value)}
          placeholder={text.whisperPlaceholder}
          value={content}
        />
        <div className="panel-actions">
          <button className="primary-button" disabled={sending} type="submit">
            {sending ? text.saving : text.whisperSend}
          </button>
        </div>
      </form>
    </section>
  );
}

interface ValidationHintProps {
  children: string;
  isValid: boolean;
  isVisible: boolean;
}

function ValidationHint({ children, isValid, isVisible }: ValidationHintProps) {
  if (!isVisible) {
    return null;
  }

  return (
    <p className={isValid ? "validation-hint valid" : "validation-hint invalid"}>
      <span className="validation-dot" />
      {children}
    </p>
  );
}

function FancySelect({
  value,
  onChange,
  options,
  ariaLabel
}: {
  value: string;
  onChange: (value: string) => void;
  options: FancySelectOption[];
  ariaLabel: string;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  return (
    <div className={open ? "fancy-select open" : "fancy-select"} ref={rootRef}>
      <button
        aria-expanded={open}
        aria-label={ariaLabel}
        className="fancy-select-trigger"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((current) => !current);
        }}
        type="button"
      >
        <span>{selected.label}</span>
        <i aria-hidden="true" />
      </button>

      {open ? (
        <div className="fancy-select-menu">
          {options.map((option) => (
            <button
              className={option.value === value ? "active" : ""}
              key={`${ariaLabel}-${option.value || "empty"}`}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onChange(option.value);
                setOpen(false);
              }}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function BirthdayField({
  value,
  onChange
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const selectedDate = parseDateInput(value);
  const fieldRef = useRef<HTMLLabelElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const baseDate = selectedDate ?? new Date();
    return new Date(baseDate.getFullYear(), baseDate.getMonth(), 1);
  });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const nextSelectedDate = parseDateInput(value);

    if (nextSelectedDate) {
      setCalendarMonth(
        new Date(nextSelectedDate.getFullYear(), nextSelectedDate.getMonth(), 1)
      );
    }
  }, [value]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const timer = window.setTimeout(() => {
      const rect = popoverRef.current?.getBoundingClientRect();

      if (!rect) {
        return;
      }

      const overflow = rect.bottom - (window.innerHeight - 16);

      if (overflow > 0) {
        window.scrollBy({
          top: overflow + 12,
          behavior: "smooth"
        });
      }
    }, 40);

    return () => window.clearTimeout(timer);
  }, [open]);

  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1)
  ];

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  function changeMonth(offset: number) {
    setCalendarMonth(new Date(year, month + offset, 1));
  }

  function changeYear(offset: number) {
    setCalendarMonth(new Date(year + offset, month, 1));
  }

  function chooseDay(day: number) {
    onChange(formatDateInput(new Date(year, month, day)));
    setOpen(false);
  }

  return (
    <label className={open ? "field birthday-field open" : "field birthday-field"} ref={fieldRef}>
      <span>{text.birthday}</span>
      <div className="date-shell">
        <input
          inputMode="numeric"
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setOpen(true)}
          placeholder={text.birthdayPlaceholder}
          type="text"
          value={value}
        />
        <button
          aria-label={text.openCalendar}
          className="calendar-trigger"
          onClick={() => setOpen((nextOpen) => !nextOpen)}
          type="button"
        >
          <span />
        </button>
      </div>

      {open ? (
        <div className="calendar-popover" ref={popoverRef}>
          <div className="calendar-topbar">
            <div className="calendar-nav-group">
              <button aria-label={text.previousYear} onClick={() => changeYear(-1)} type="button">
                {"\u00ab"}
              </button>
              <button
                aria-label={text.previousMonth}
                onClick={() => changeMonth(-1)}
                type="button"
              >
                {"\u2039"}
              </button>
            </div>
            <strong>
              {year}-{String(month + 1).padStart(2, "0")}
            </strong>
            <div className="calendar-nav-group">
              <button aria-label={text.nextMonth} onClick={() => changeMonth(1)} type="button">
                {"\u203a"}
              </button>
              <button aria-label={text.nextYear} onClick={() => changeYear(1)} type="button">
                {"\u00bb"}
              </button>
            </div>
          </div>

          <div className="calendar-weekdays">
            {["\u65e5", "\u4e00", "\u4e8c", "\u4e09", "\u56db", "\u4e94", "\u516d"].map(
              (weekday) => (
                <span key={weekday}>{weekday}</span>
              )
            )}
          </div>

          <div className="calendar-grid">
            {cells.map((day, index) =>
              day ? (
                <button
                  className={isSameDate(selectedDate, new Date(year, month, day)) ? "active" : ""}
                  key={`${year}-${month}-${day}`}
                  onClick={() => chooseDay(day)}
                  type="button"
                >
                  {day}
                </button>
              ) : (
                <span aria-hidden="true" key={`blank-${index}`} />
              )
            )}
          </div>

          <div className="calendar-actions">
            <button
              onClick={() => {
                onChange(formatDateInput(new Date()));
                setCalendarMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
                setOpen(false);
              }}
              type="button"
            >
              {text.calendarToday}
            </button>
            <button
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              type="button"
            >
              {text.calendarClear}
            </button>
          </div>
        </div>
      ) : null}
    </label>
  );
}

function LoadingScreen() {
  const refresh = usePullToRefresh(reloadCurrentPage);

  return (
    <main className="page-shell" {...refresh.handlers}>
      <PullRefreshIndicator pullDistance={refresh.pullDistance} refreshing={refresh.refreshing} />
      <div className="scene-frame scene-frame-page scene-frame-centered">
        <section className="list-status">{text.loading}</section>
      </div>
    </main>
  );
}

function PullRefreshIndicator({
  pullDistance,
  refreshing
}: {
  pullDistance: number;
  refreshing: boolean;
}) {
  const visible = pullDistance > 0 || refreshing;

  return (
    <div className={visible ? "pull-indicator visible" : "pull-indicator"}>
      {refreshing ? text.loading : pullDistance > 78 ? text.releaseRefresh : text.pullRefresh}
    </div>
  );
}

function Toast({ toast, onClose }: { toast: ToastState | null; onClose: () => void }) {
  useEffect(() => {
    if (!toast) {
      return;
    }

    const timer = window.setTimeout(onClose, 2600);
    return () => window.clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) {
    return null;
  }

  return (
    <button className={`toast ${toast.type}`} onClick={onClose} type="button">
      {toast.message}
    </button>
  );
}

function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel,
  loading,
  onConfirm,
  onCancel
}: {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  loading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!isOpen) {
    return null;
  }

  return (
    <div className="modal-backdrop" onClick={onCancel} role="presentation">
      <section
        aria-modal="true"
        className="modal-card"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <p className="brand-kicker">{text.catchMemory}</p>
        <h2>{title}</h2>
        <p>{message}</p>
        <div className="panel-actions wrap">
          <button className="secondary-pill" disabled={loading} onClick={onCancel} type="button">
            {text.cancel}
          </button>
          <button className="ghost-button danger" disabled={loading} onClick={onConfirm} type="button">
            {loading ? text.saving : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}

function AvatarView({ avatarUrl, name }: { avatarUrl: string | null; name: string }) {
  return (
    <div className="avatar-view">
      {avatarUrl ? <img alt="" src={avatarUrl} /> : <span>{name[0] || text.title[0]}</span>}
    </div>
  );
}

function usePullToRefresh(onRefresh: () => void | Promise<void>) {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const touchStartY = useRef(0);
  const tracking = useRef(false);

  async function finishRefresh() {
    setRefreshing(true);

    try {
      await onRefresh();
    } finally {
      setPullDistance(0);
      setRefreshing(false);
      touchStartY.current = 0;
      tracking.current = false;
    }
  }

  function onTouchStart(event: TouchEvent<HTMLElement>) {
    if (refreshing || event.touches.length !== 1) {
      return;
    }

    if (window.scrollY <= 0) {
      touchStartY.current = event.touches[0].clientY;
      tracking.current = true;
    }
  }

  function onTouchMove(event: TouchEvent<HTMLElement>) {
    if (!tracking.current || refreshing) {
      return;
    }

    const delta = event.touches[0].clientY - touchStartY.current;

    if (delta <= 0) {
      setPullDistance(0);
      return;
    }

    setPullDistance(Math.min(delta * 0.72, 110));
  }

  function onTouchCancel() {
    setPullDistance(0);
    touchStartY.current = 0;
    tracking.current = false;
  }

  function onTouchEnd() {
    if (refreshing) {
      return;
    }

    if (pullDistance > 78) {
      void finishRefresh();
      return;
    }

    onTouchCancel();
  }

  return {
    pullDistance,
    refreshing,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel
    }
  };
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="fact-row">
      <span>{label}</span>
      <strong>{value || "-"}</strong>
    </div>
  );
}

function profileToForm(profile: UserProfile): ProfileFormState {
  return {
    realName: profile.realName ?? "",
    username: profile.username,
    phone: profile.phone,
    gender: profile.gender ?? "",
    birthday: profile.birthday ?? "",
    avatarAssetId: profile.avatarAssetId,
    avatarUrl: profile.avatarUrl
  };
}

function projectToForm(project: FriendProject | ProjectDetail): ProjectFormState {
  return {
    friendName: project.friendName,
    friendGender: project.friendGender,
    ownerMessage: project.ownerMessage,
    coverAssetId: project.coverAssetId,
    coverUrl: project.coverUrl
  };
}

function friendDetailsToForm(project: ProjectDetail): GuestDetailFormState {
  return {
    birthday: project.friendDetails.birthday || "",
    qq: project.friendDetails.qq || "",
    phone: project.friendDetails.phone || "",
    wechat: project.friendDetails.wechat || "",
    friendMessage: project.friendDetails.friendMessage || ""
  };
}

function avatarInitial(form: ProfileFormState) {
  return form.realName[0] || form.username[0] || text.title[0];
}

function genderLabel(gender: string) {
  if (gender === "MALE") {
    return text.genderMale;
  }

  if (gender === "FEMALE") {
    return text.genderFemale;
  }

  if (gender === "OTHER") {
    return text.genderOther;
  }

  return text.genderUnknown;
}

function formatShortDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value || "-";
  }

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function formatDateTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value || "-";
  }

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes()
  ).padStart(2, "0")}`;
}

function formatAgeLabel(birthday: string) {
  const age = calculateAgeFromBirthday(birthday);

  if (age === null) {
    return `${text.age}\uff1a${text.ageUnknown}`;
  }

  return `${text.age}\uff1a${age} \u5c81`;
}

function calculateAgeFromBirthday(birthday: string) {
  const date = parseDateInput(birthday);

  if (!date) {
    return null;
  }

  const today = new Date();
  let age = today.getFullYear() - date.getFullYear();
  const hasBirthdayPassed =
    today.getMonth() > date.getMonth() ||
    (today.getMonth() === date.getMonth() && today.getDate() >= date.getDate());

  if (!hasBirthdayPassed) {
    age -= 1;
  }

  return age >= 0 ? age : null;
}

function formatMessageTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value || "-";
  }

  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(
    2,
    "0"
  )} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function inviteStatusLabel(status: InviteStatus) {
  if (status === "EXPIRED") {
    return text.inviteExpired;
  }

  if (status === "REVOKED") {
    return text.inviteRevokedStatus;
  }

  return text.inviteActive;
}

function buildInviteExpiryDate(option: string) {
  const expiresAt = new Date();

  if (option === "7d") {
    expiresAt.setDate(expiresAt.getDate() + 7);
  } else if (option === "90d") {
    expiresAt.setDate(expiresAt.getDate() + 90);
  } else if (option === "1y") {
    expiresAt.setFullYear(expiresAt.getFullYear() + 1);
  } else if (option === "3y") {
    expiresAt.setFullYear(expiresAt.getFullYear() + 3);
  } else if (option === "5y") {
    expiresAt.setFullYear(expiresAt.getFullYear() + 5);
  } else {
    expiresAt.setDate(expiresAt.getDate() + 30);
  }

  return expiresAt.toISOString();
}

function parseDateInput(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

function formatDateInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function isSameDate(left: Date | null, right: Date) {
  return Boolean(
    left &&
      left.getFullYear() === right.getFullYear() &&
      left.getMonth() === right.getMonth() &&
      left.getDate() === right.getDate()
  );
}

async function prepareImageUpload(file: File) {
  const targetBytes = 4.5 * 1024 * 1024;
  const maxDimension = 1800;

  if (file.size <= targetBytes && Math.max(...(await readImageDimensions(file))) <= maxDimension) {
    return {
      dataUrl: await readFileAsDataUrl(file),
      fileName: file.name,
      mimeType: file.type || "image/jpeg"
    };
  }

  try {
    const image = await loadImageElement(file);
    let scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    let quality = 0.9;
    let blob = await renderCompressedImage(image, scale, quality);

    while (blob.size > targetBytes && (quality > 0.56 || scale > 0.5)) {
      if (blob.size > targetBytes && quality > 0.56) {
        quality -= 0.08;
      } else {
        scale *= 0.88;
      }

      blob = await renderCompressedImage(image, scale, quality);
    }

    return {
      dataUrl: await readBlobAsDataUrl(blob),
      fileName: replaceFileExtension(file.name, ".jpg"),
      mimeType: "image/jpeg"
    };
  } catch {
    throw new Error(text.imageProcessingFailed);
  }
}

async function renderCompressedImage(
  image: HTMLImageElement,
  scale: number,
  quality: number
) {
  const canvas = document.createElement("canvas");
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error(text.imageProcessingFailed);
  }

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);

  return canvasToBlob(canvas, "image/jpeg", quality);
}

function readImageDimensions(file: File) {
  return loadImageElement(file).then((image) => [image.naturalWidth, image.naturalHeight] as const);
}

function loadImageElement(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(text.imageProcessingFailed));
    };

    image.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(text.imageProcessingFailed));
          return;
        }

        resolve(blob);
      },
      type,
      quality
    );
  });
}

function readBlobAsDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function replaceFileExtension(fileName: string, nextExtension: string) {
  const normalizedFileName = fileName.trim() || "image";
  const dotIndex = normalizedFileName.lastIndexOf(".");

  if (dotIndex <= 0) {
    return `${normalizedFileName}${nextExtension}`;
  }

  return `${normalizedFileName.slice(0, dotIndex)}${nextExtension}`;
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function downloadRemoteImage(url: string, fileName: string) {
  const anchor = document.createElement("a");

  try {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(text.genericError);
    }

    const blob = await response.blob();
    const objectUrl = window.URL.createObjectURL(blob);
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.URL.revokeObjectURL(objectUrl);
    return;
  } catch {
    anchor.href = url;
    anchor.target = "_blank";
    anchor.rel = "noreferrer";
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }
}

function buildGalleryDownloadName(projectName: string, item: ProjectGalleryItem) {
  const originalName = item.originalName?.trim();

  if (originalName) {
    return originalName;
  }

  const suffix = item.mimeType === "image/png" ? ".png" : ".jpg";
  return `${projectName || "redbean"}-${formatShortDate(item.createdAt)}${suffix}`;
}

function reloadCurrentPage() {
  window.location.reload();
}

function logoutAndNavigate(navigate: ReturnType<typeof useNavigate>) {
  clearSession();
  navigate("/auth/login", { replace: true });
}

function handleAuthError(error: unknown, navigate: ReturnType<typeof useNavigate>) {
  const message = extractMessage(error);

  if (message.includes("\u767b\u5f55") || message.includes("Unauthorized")) {
    clearSession();
    navigate("/auth/login", { replace: true });
  }
}

function extractMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return text.genericError;
}

export default App;
