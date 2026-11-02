/**
 * Shared primitives for administrator pages. Importing this module loads the
 * token layer + base classes (adminUI.css); pages may then use the tokens
 * (--admin-*) in their own CSS for anything genuinely page-specific.
 */
import AdminCard from './AdminCard';
import PillButton from './PillButton';
import PageHeading from './PageHeading';
import Notice from './Notice';
import StateBlock from './StateBlock';

export { AdminCard, PillButton, PageHeading, Notice, StateBlock };
