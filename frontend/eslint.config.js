import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import eslintConfigPrettier from 'eslint-config-prettier';

const GENERIC_HANDLER_NAMES = new Set([
  'handleClick',
  'handleChange',
  'handleSubmit',
  'handlePress',
  'handleSelect',
  'handleOpen',
  'handleClose',
  'handleInput',
  'handleFocus',
  'handleBlur',
  'handleKeyDown',
  'handleAction',
]);

const SPECIFIC_HANDLE_REGEX = /^handle[A-Z][a-zA-Z0-9]{2,}$/;

const flexGridOnlyPlugin = {
  rules: {
    'no-div': {
      meta: {
        type: 'problem',
        docs: { description: 'Require Flex or Grid instead of raw div elements.' },
        fixable: 'code',
        schema: [],
      },
      create(context) {
        const filename = context.getFilename().replaceAll('\\', '/');
        const isLayoutPrimitive = filename.endsWith('/components/ui/Layout.tsx');
        const isButtonPrimitive = filename.endsWith('/components/ui/Button.tsx');
        const isUiBarrel = filename.endsWith('/components/ui/index.ts');
        return {
          JSXOpeningElement(node) {
            if (
              !isLayoutPrimitive &&
              node.name.type === 'JSXIdentifier' &&
              node.name.name === 'div'
            ) {
              context.report({
                node,
                message: 'Raw <div> elements are disallowed. Use Flex or Grid from "@/components/ui/Layout".',
              });
            }
            if (!isButtonPrimitive && node.name.type === 'JSXIdentifier' && node.name.name === 'button') {
              context.report({
                node,
                message: 'Use the shared Button component instead of a native <button>.',
              });
            }
            if (node.name.type === 'JSXIdentifier' && node.name.name === 'Flex') {
              const className = node.attributes.find(
                (attribute) =>
                  attribute.type === 'JSXAttribute' &&
                  attribute.name.type === 'JSXIdentifier' &&
                  attribute.name.name === 'className',
              );
              const classValue =
                className?.type === 'JSXAttribute' &&
                className.value
                  ? context.sourceCode.getText(className.value)
                  : '';
              const direction = node.attributes.find(
                (attribute) =>
                  attribute.type === 'JSXAttribute' &&
                  attribute.name.type === 'JSXIdentifier' &&
                  attribute.name.name === 'direction',
              );
              const isColumn =
                direction?.type === 'JSXAttribute' &&
                direction.value?.type === 'Literal' &&
                direction.value.value === 'col';
              if (/\bspace-y-/.test(classValue) && !isColumn) {
                context.report({
                  node,
                  message: 'Flex containers using space-y-* must declare direction="col".',
                });
              }
              if (/\bdivide-y(?:-[^\s"'`]+)?/.test(classValue) && !isColumn) {
                context.report({
                  node,
                  message: 'Flex containers using divide-y-* must declare direction="col".',
                  fix: (fixer) => fixer.insertTextAfter(node.name, ' direction="col"'),
                });
              }
              const children = node.parent?.type === 'JSXElement' ? node.parent.children : [];
              const childElements = children.filter((child) => child.type === 'JSXElement');
              const directChildTags = childElements.map((child) =>
                child.openingElement.name.type === 'JSXIdentifier' ? child.openingElement.name.name : '',
              );
              const hasFieldLabel = directChildTags.includes('label');
              const hasFieldControl = directChildTags.some((tag) =>
                ['input', 'select', 'textarea'].includes(tag),
              );
              const hasFieldError = directChildTags.includes('FieldError');
              if (
                ((hasFieldLabel && hasFieldControl) || (hasFieldControl && hasFieldError)) &&
                !isColumn
              ) {
                context.report({
                  node,
                  message: 'Flex field groups containing a label and control must declare direction="col".',
                  fix: (fixer) => fixer.insertTextAfter(node.name, ' direction="col"'),
                });
              }
              const hasRowLayout =
                node.attributes.some(
                  (attribute) =>
                    attribute.type === 'JSXAttribute' &&
                    ['align', 'justify', 'direction', 'wrap', 'gap'].includes(attribute.name.name),
                ) || /\b(?:flex-row|inline-flex|items-|justify-)/.test(classValue);
              if (!direction && childElements.length > 1) {
                const inferredDirection = hasRowLayout ? 'row' : 'col';
                context.report({
                  node,
                  message: 'Flex containers with multiple children must declare an explicit direction.',
                  fix: (fixer) => fixer.insertTextAfter(node.name, ` direction="${inferredDirection}"`),
                });
              }
              const hasHeadingAndDescription =
                directChildTags.some((tag) => ['h1', 'h2', 'h3', 'CardTitle'].includes(tag)) &&
                directChildTags.some((tag) => ['p', 'CardDescription'].includes(tag));
              const isStackedCard =
                childElements.length > 1 &&
                /\brounded(?:-[^\s"'`]+)?/.test(classValue) &&
                /\bborder(?:-[^\s"'`]+)?/.test(classValue);
              if (!isColumn && !hasRowLayout && (hasHeadingAndDescription || isStackedCard)) {
                context.report({
                  node,
                  message: 'Stacked Flex content must declare direction="col".',
                  fix: (fixer) => fixer.insertTextAfter(node.name, ' direction="col"'),
                });
              }
            }
          },
          ImportDeclaration(node) {
            if (
              !isUiBarrel &&
              typeof node.source.value === 'string' &&
              node.source.value.startsWith('.')
            ) {
              context.report({
                node,
                message: 'Use the @/ alias for internal source imports.',
              });
            }
          },
          ExportNamedDeclaration(node) {
            if (
              !isUiBarrel &&
              node.source &&
              typeof node.source.value === 'string' &&
              node.source.value.startsWith('.')
            ) {
              context.report({
                node,
                message: 'Use the @/ alias for internal source exports.',
              });
            }
          },
          ExportAllDeclaration(node) {
            if (
              !isUiBarrel &&
              typeof node.source.value === 'string' &&
              node.source.value.startsWith('.')
            ) {
              context.report({
                node,
                message: 'Use the @/ alias for internal source exports.',
              });
            }
          },
          CallExpression(node) {
            if (
              node.callee.type === 'Import' &&
              node.arguments[0]?.type === 'Literal' &&
              typeof node.arguments[0].value === 'string' &&
              node.arguments[0].value.startsWith('.')
            ) {
              context.report({
                node,
                message: 'Use the @/ alias for dynamic internal source imports.',
              });
            }
          },
        };
      },
    },
  },
};

const eventHandlerRulesPlugin = {
  rules: {
    'specific-jsx-handler': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Require separated JSX event handlers with specific names starting with `handle` (e.g., handleCreateCycle).',
        },
        schema: [],
      },
      create(context) {
        const validateHandlerName = (node, name) => {
          if (!SPECIFIC_HANDLE_REGEX.test(name)) {
            context.report({
              node,
              message: `Event handler "${name}" must be separated and start with "handle" followed by a specific PascalCase action (e.g., handleCreateCycle).`,
            });
            return;
          }
          if (GENERIC_HANDLER_NAMES.has(name)) {
            context.report({
              node,
              message: `Event handler name "${name}" is too generic; choose a domain-specific name (e.g., handleSubmitGoalPlan).`,
            });
          }
        };

        return {
          JSXAttribute(node) {
            if (node.name?.type !== 'JSXIdentifier' || !/^on[A-Z]/.test(node.name.name)) {
              return;
            }
            if (!node.value || node.value.type !== 'JSXExpressionContainer') {
              return;
            }

            const expr = node.value.expression;
            if (expr.type === 'ArrowFunctionExpression' || expr.type === 'FunctionExpression') {
              context.report({
                node: expr,
                message:
                  'Inline JSX event handlers are disallowed; extract a named handler function starting with "handle".',
              });
              return;
            }

            if (expr.type === 'Identifier') {
              validateHandlerName(expr, expr.name);
              return;
            }

            if (expr.type === 'CallExpression') {
              const callee = expr.callee;
              const isRhfHandleSubmit =
                (callee.type === 'Identifier' && callee.name === 'handleSubmit') ||
                (callee.type === 'MemberExpression' &&
                  callee.property?.type === 'Identifier' &&
                  callee.property.name === 'handleSubmit');

              if (isRhfHandleSubmit && expr.arguments.length >= 1) {
                const submitArg = expr.arguments[0];
                if (submitArg.type === 'ArrowFunctionExpression' || submitArg.type === 'FunctionExpression') {
                  context.report({
                    node: submitArg,
                    message:
                      'Extract form submit callback into a specific named handler function starting with "handle".',
                  });
                } else if (submitArg.type === 'Identifier') {
                  validateHandlerName(submitArg, submitArg.name);
                }
                return;
              }

              context.report({
                node: expr,
                message:
                  'Do not invoke functions or build inline handlers inside JSX event props; pass a dedicated handle* reference.',
              });
            }
          },
        };
      },
    },
  },
};

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules', 'jest.config.cjs'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      'event-handlers': eventHandlerRulesPlugin,
      'flex-grid': flexGridOnlyPlugin,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-hooks/incompatible-library': 'off',
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true, allowExportNames: ['useAuth'] },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'event-handlers/specific-jsx-handler': 'error',
      'flex-grid/no-div': 'error',
    },
  },
  eslintConfigPrettier,
);
