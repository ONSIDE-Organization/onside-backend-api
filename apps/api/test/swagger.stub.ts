const decorator = () => () => undefined;

class DocumentBuilder {
  setTitle() {
    return this;
  }
  setDescription() {
    return this;
  }
  setVersion() {
    return this;
  }
  addBearerAuth() {
    return this;
  }
  addTag() {
    return this;
  }
  addServer() {
    return this;
  }
  build() {
    return {};
  }
}

const SwaggerModule = {
  createDocument: () => ({}),
  setup: () => undefined,
};

const stub: Record<string, unknown> = {
  DocumentBuilder,
  SwaggerModule,
};

module.exports = new Proxy(stub, {
  get(target, prop) {
    if (prop === '__esModule') return true;
    if (prop in target) return target[prop as string];
    return decorator;
  },
});
